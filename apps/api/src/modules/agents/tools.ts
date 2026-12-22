import { z } from "zod";
import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/errors.js";
import { calendarCreate, calendarList, driveRead, driveSearch, gmailSearch, gmailThread, gmailWrite } from "../integrations/google.tools.js";

export interface ToolContext { userId: number; conversationId?: number; signal?: AbortSignal; confirmed?: boolean; }
export interface Tool {
  name: string; description: string; schema: z.ZodType; writes: boolean;
  execute(input: unknown, context: ToolContext): Promise<Record<string, unknown>>;
}
const text = z.string().trim().min(1).max(2000);
const emptyText = z.string().trim().max(2000).default("");
const page = z.number().int().min(1).max(500).default(1);
const category = z.enum(["latest", "popular", "top_rated"]).default("latest");
function tool<T extends z.ZodType>(name: string, description: string, schema: T, run: (args: z.output<T>, context: ToolContext) => Promise<Record<string, unknown>>, writes = false): Tool {
  return { name, description, schema, writes, async execute(input, context) {
    const args = schema.parse(input);
    if (writes && !context.confirmed) return { success: false, error: "confirmation_required", action: { name, args, description } };
    try { return await run(args, context); }
    catch (error) { return { success: false, error: error instanceof HttpError ? error.message : "The provider could not complete this request." }; }
  } };
}

async function provider<T>(url: string, options: RequestInit, signal?: AbortSignal): Promise<T> {
  const combined = signal ? AbortSignal.any([signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000);
  const attempts = !options.method || options.method === "GET" ? 2 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: combined });
      if (response.ok) return response.json() as Promise<T>;
      await response.body?.cancel();
      if (attempt + 1 < attempts && [429, 500, 502, 503, 504].includes(response.status)) continue;
      throw new HttpError(502, `External provider request failed (${response.status}).`);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof HttpError) throw error;
      if (attempt + 1 === attempts) throw new HttpError(502, "External provider network request failed or timed out.");
    }
  }
  throw new HttpError(502, "External provider is unavailable.");
}
export async function webSearch(query: string, signal?: AbortSignal) {
  if (!env.tavilyApiKey) throw new HttpError(503, "Tavily search is not configured.");
  const data = await provider<{ results?: { title: string; url: string; content: string }[] }>("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_key: env.tavilyApiKey, query, search_depth: "basic", max_results: 5 }) }, signal);
  return { success: true, query, results: data.results ?? [] };
}
interface Movie { id: number; title: string; original_title?: string; original_language?: string; overview?: string; release_date?: string; vote_average?: number; poster_path?: string; [key: string]: unknown; }
interface MovieList { results?: Movie[]; total_results?: number; total_pages?: number; page?: number; }
async function tmdb<T>(path: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  if (!env.tmdbToken) throw new HttpError(503, "TMDB is not configured.");
  return provider<T>(`https://api.themoviedb.org/3/${path}?${new URLSearchParams({ language: "en-IN", ...params })}`, { headers: { Authorization: `Bearer ${env.tmdbToken}`, Accept: "application/json" } }, signal);
}
const normalize = (item: Movie) => ({ id: item.id, title: item.title, original_title: item.original_title, original_language: item.original_language, overview: item.overview, release_date: item.release_date, rating: item.vote_average, poster_path: item.poster_path });
async function movies(path: string, params: Record<string, string>, signal?: AbortSignal, limit = 10) {
  const data = await tmdb<MovieList>(path, params, signal);
  return { success: true, total_results: data.total_results, total_pages: data.total_pages, page: data.page, results: (data.results ?? []).slice(0, limit).map(normalize) };
}
async function findMovie(title: string, signal?: AbortSignal) {
  const data = await tmdb<MovieList>("search/movie", { query: title, include_adult: "false", language: "en-US" }, signal);
  if (!data.results?.[0]) throw new HttpError(404, "The requested movie could not be found.");
  return data.results[0];
}
async function discover(language: string | null, selected: "latest" | "popular" | "top_rated", currentPage: number, signal?: AbortSignal) {
  const sort = { latest: "primary_release_date.desc", popular: "popularity.desc", top_rated: "vote_average.desc" };
  return { ...await movies("discover/movie", { region: "IN", sort_by: sort[selected], "release_date.lte": `${new Date().getFullYear()}-12-31`, "vote_count.gte": selected === "top_rated" ? "10" : "1", page: String(currentPage), ...(language ? { with_original_language: language } : {}) }, signal), language_filter: language ?? "all", category: selected };
}
async function travel(query: string, extra: Record<string, unknown>, signal?: AbortSignal) {
  const result = await webSearch(query, signal);
  return { ...extra, success: true, results: result.results.map(({ title, url, content }) => ({ title, url, snippet: content })), booking_mode: "external_redirect" };
}
interface Segment { origin?: { iata_code?: string }; destination?: { iata_code?: string }; departing_at?: string; arriving_at?: string; marketing_carrier?: { name?: string; iata_code?: string }; marketing_carrier_flight_number?: string; }

const mailArgs = z.object({ to: z.string().email().max(254), subject: z.string().min(1).max(200).regex(/^[^\r\n]*$/), body: z.string().min(1).max(20_000), thread_id: z.string().max(200).optional() });
export const tools: Tool[] = [
  tool("web_search", "Search current web information, news and weather.", z.object({ query: text }), (a, c) => webSearch(a.query, c.signal)),
  tool("movie_search", "Search movies by title.", z.object({ movie_title: text }), (a, c) => movies("search/movie", { query: a.movie_title, include_adult: "false", language: "en-US" }, c.signal, 5)),
  tool("now_playing_movies", "Movies playing in Indian theatres.", z.object({ page }), (a, c) => movies("movie/now_playing", { region: "IN", page: String(a.page) }, c.signal, 20)),
  ...(["popular", "upcoming"] as const).map((name) => tool(`${name}_movies`, `${name} movies in India.`, z.object({ page }), (a, c) => movies(`movie/${name}`, { region: "IN", page: String(a.page) }, c.signal, 20))),
  ...(["latest", "popular", "top_rated"] as const).map((name) => tool(`malayalam_${name}_movies`, `${name} Malayalam movies.`, z.object({ page }), (a, c) => discover("ml", name, a.page, c.signal))),
  tool("filtered_movies", "Discover movies by original language and category.", z.object({ language_code: z.string().regex(/^[a-z]{2}$/).nullable().default(null), category, page }), (a, c) => discover(a.language_code, a.category, a.page, c.signal)),
  tool("movie_details", "Movie runtime, genres, rating and overview.", z.object({ movie_title: text }), async (a, c) => {
    const found = await findMovie(a.movie_title, c.signal);
    const data = await tmdb<Movie>(`movie/${found.id}`, {}, c.signal);
    return { ...data, ...normalize(data), success: true };
  }),
  tool("movie_credits", "Movie cast, director and writers.", z.object({ movie_title: text }), async (a, c) => {
    const found = await findMovie(a.movie_title, c.signal);
    const data = await tmdb<{ cast?: Record<string, unknown>[]; crew?: { name: string; job: string; department: string }[] }>(`movie/${found.id}/credits`, {}, c.signal);
    return { success: true, movie_id: found.id, cast: data.cast?.slice(0, 10) ?? [], crew: data.crew?.filter((person) => ["Director", "Writer", "Screenplay"].includes(person.job)) ?? [] };
  }),
  tool("movie_videos", "Movie trailers and teasers on YouTube.", z.object({ movie_title: text }), async (a, c) => {
    const found = await findMovie(a.movie_title, c.signal);
    const data = await tmdb<{ results?: { site: string; key: string; name: string; type: string; official: boolean }[] }>(`movie/${found.id}/videos`, { language: "en-US" }, c.signal);
    return { success: true, movie_id: found.id, videos: data.results?.filter((item) => item.site === "YouTube") ?? [] };
  }),
  tool("bookmyshow_movie_redirect", "Verify a movie and find an official BookMyShow link; no booking.", z.object({ movie_title: text }), async (a, c) => {
    const found = await findMovie(a.movie_title, c.signal);
    let bookingUrl = "https://in.bookmyshow.com/explore/movies";
    try {
      const result = await webSearch(`site:in.bookmyshow.com ${found.title} BookMyShow movie`, c.signal);
      for (const item of result.results) { const url = new URL(item.url); if (url.protocol === "https:" && (url.hostname === "in.bookmyshow.com" || url.hostname.endsWith(".bookmyshow.com"))) { bookingUrl = url.href; break; } }
    } catch { /* A verified title can still link to the official listing. */ }
    return { success: true, movie_title: found.title, tmdb_verified: true, tmdb_movie_id: found.id, booking_url: bookingUrl, booking_mode: "external_redirect", message: "Select your city and complete booking on BookMyShow." };
  }),
  tool("flight_search", "Find Duffel flight offers. No ticket booking or payment.", z.object({ origin: z.string().regex(/^[A-Z]{3}$/), destination: z.string().regex(/^[A-Z]{3}$/), departure_date: z.iso.date(), adults: z.number().int().min(1).max(9).default(1), cabin_class: z.enum(["economy", "premium_economy", "business", "first"]).default("economy") }), async (a, c) => {
    if (!env.duffelToken) throw new HttpError(503, "Duffel is not configured.");
    const data = await provider<{ data?: { offers?: { total_amount: string; total_currency: string; slices: { segments: Segment[] }[] }[] } }>("https://api.duffel.com/air/offer_requests?return_offers=true", { method: "POST", headers: { Authorization: `Bearer ${env.duffelToken}`, "Duffel-Version": "v2", "Content-Type": "application/json" }, body: JSON.stringify({ data: { slices: [{ origin: a.origin, destination: a.destination, departure_date: a.departure_date }], passengers: Array.from({ length: a.adults }, () => ({ type: "adult" })), cabin_class: a.cabin_class } }) }, c.signal);
    return { success: true, origin: a.origin, destination: a.destination, departure_date: a.departure_date, offers: (data.data?.offers ?? []).slice(0, 5).map((item) => { const segments = item.slices[0]?.segments ?? []; const first = segments[0]; const last = segments.at(-1); return { airline: first?.marketing_carrier?.name, flight_number: `${first?.marketing_carrier?.iata_code ?? ""}${first?.marketing_carrier_flight_number ?? ""}`, from: first?.origin?.iata_code, to: last?.destination?.iata_code, departure: first?.departing_at, arrival: last?.arriving_at, price: `${item.total_amount} ${item.total_currency}`, mode: env.duffelToken.startsWith("duffel_test_") ? "duffel_sandbox_test" : "offer_search_only" }; }) };
  }),
  tool("search_hotels", "Search hotel links; final booking happens externally.", z.object({ city: text, check_in: emptyText, check_out: emptyText, budget: emptyText }), (a, c) => travel(`best hotels in ${a.city} ${a.check_in} ${a.check_out} ${a.budget} price rating booking`, a, c.signal)),
  tool("search_restaurants", "Search restaurant and dining links.", z.object({ location: text, cuisine: emptyText }), (a, c) => travel(`best ${a.cuisine} restaurants in ${a.location} reviews rating Zomato Swiggy Google`, a, c.signal)),
  tool("search_trains", "Search train schedules and official IRCTC link.", z.object({ origin: text, destination: text, travel_date: emptyText }), (a, c) => travel(`trains from ${a.origin} to ${a.destination} ${a.travel_date} IRCTC schedule timings`, { ...a, official_booking_url: "https://www.irctc.co.in/nget/train-search" }, c.signal)),
  tool("search_buses", "Search buses and official KSRTC Swift/RedBus links.", z.object({ origin: text, destination: text, travel_date: emptyText }), (a, c) => travel(`buses from ${a.origin} to ${a.destination} ${a.travel_date} KSRTC RedBus timings`, { ...a, official_booking_urls: ["https://onlineksrtcswift.com/", "https://www.redbus.in/"] }, c.signal)),
  tool("gmail_search", "Search the connected user's Gmail messages.", z.object({ query: emptyText, max_results: z.number().int().min(1).max(10).default(5) }), (a, c) => gmailSearch(c.userId, a.query, a.max_results)),
  tool("gmail_get_thread_text", "Read the connected user's Gmail thread.", z.object({ thread_id: text }), (a, c) => gmailThread(c.userId, a.thread_id)),
  tool("gmail_draft", "Prepare a Gmail draft. Requires user confirmation.", mailArgs, (a, c) => gmailWrite(c.userId, true, a), true),
  tool("gmail_send", "Send Gmail to the specified recipient. Requires user confirmation.", mailArgs, (a, c) => gmailWrite(c.userId, false, a), true),
  tool("calendar_list", "List upcoming events in the connected primary calendar.", z.object({ days_ahead: z.number().int().min(1).max(30).default(7), max_results: z.number().int().min(1).max(20).default(10) }), (a, c) => calendarList(c.userId, a.days_ahead, a.max_results)),
  tool("calendar_create", "Create a calendar event and attendees. Requires confirmation.", z.object({ summary: text, start_iso: z.iso.datetime({ offset: true }), end_iso: z.iso.datetime({ offset: true }), description: emptyText, attendees: z.array(z.string().email()).max(20).default([]) }), (a, c) => calendarCreate(c.userId, a), true),
  tool("drive_search", "Search filenames in the connected user's Drive.", z.object({ query: emptyText, max_results: z.number().int().min(1).max(10).default(5) }), (a, c) => driveSearch(c.userId, a.query, a.max_results)),
  tool("drive_read", "Read a Google Doc or text file from connected Drive.", z.object({ file_id: text }), (a, c) => driveRead(c.userId, a.file_id)),
];

export function findTool(name: string): Tool {
  const selected = tools.find((item) => item.name === name);
  if (!selected) throw new HttpError(400, "Unknown tool.");
  return selected;
}

export async function tmdbMovieById(kind: "details" | "credits" | "videos", movieId: number) {
  // Share the chat tools' normalization while preserving the MCP ID contract.
  const movie = await tmdb<Movie>(`movie/${movieId}`);
  if (kind === "details") return { ...movie, ...normalize(movie), success: true };
  const result = await tmdb<Record<string, unknown>>(`movie/${movieId}/${kind}`);
  return { success: true, movie_id: movieId, ...result };
}
