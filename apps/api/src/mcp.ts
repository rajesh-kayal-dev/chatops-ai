import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { findTool } from "./modules/agents/tools.js";

// Local stdio transport only, matching the original server. No network listener
// or unauthenticated access to account-specific Google or document data.
const server = new McpServer({ name: "ChatOps tools", version: "1.0.0" });
function register(name: string, target: string, schema: z.ZodObject, transform: (args: Record<string, unknown>) => Record<string, unknown> = (args) => args) {
  server.registerTool(name, { description: findTool(target).description, inputSchema: schema }, async (args) => ({ content: [{ type: "text", text: JSON.stringify(await findTool(target).execute(transform(args), { userId: 0 })) }] }));
}
const text = z.string().min(1).max(2000);
register("chatops_web_search", "web_search", z.object({ query: text }));
register("chatops_movie_search", "movie_search", z.object({ title: text }), (args) => ({ movie_title: args.title }));
register("chatops_now_playing_movies", "now_playing_movies", z.object({}));
server.registerTool("chatops_discover_movies", { description: "Discover popular or upcoming movies.", inputSchema: z.object({ category: z.enum(["popular", "upcoming"]).default("popular") }) }, async ({ category }) => ({ content: [{ type: "text", text: JSON.stringify(await findTool(`${category}_movies`).execute({}, { userId: 0 })) }] }));
register("chatops_filtered_movies", "filtered_movies", z.object({ language_code: z.string().nullable().default(null), category: z.enum(["latest", "popular", "top_rated"]).default("latest") }));
server.registerTool("chatops_malayalam_movies", { description: "Discover Malayalam movies.", inputSchema: z.object({ category: z.enum(["latest", "popular", "top_rated"]).default("latest") }) }, async ({ category }) => ({ content: [{ type: "text", text: JSON.stringify(await findTool(`malayalam_${category}_movies`).execute({}, { userId: 0 })) }] }));
for (const kind of ["details", "credits", "videos"] as const) {
  // MCP accepts movie_id, while the chat registry accepts a title. Preserve the
  // reference contract with a provider ID lookup and the same normalized tool.
  server.registerTool(`chatops_movie_${kind}`, { description: `Movie ${kind} by TMDB ID.`, inputSchema: z.object({ movie_id: z.number().int().positive() }) }, async ({ movie_id }) => {
    const { tmdbMovieById } = await import("./modules/agents/tools.js");
    return { content: [{ type: "text", text: JSON.stringify(await tmdbMovieById(kind, movie_id)) }] };
  });
}
register("chatops_bookmyshow_redirect", "bookmyshow_movie_redirect", z.object({ movie_title: text }));
register("chatops_search_flights", "flight_search", z.object({ origin: z.string().regex(/^[A-Z]{3}$/), destination: z.string().regex(/^[A-Z]{3}$/), departure_date: z.iso.date() }));
register("chatops_search_hotels", "search_hotels", z.object({ city: text, check_in: z.string().default(""), check_out: z.string().default(""), budget: z.string().default("") }));
register("chatops_search_restaurants", "search_restaurants", z.object({ location: text, cuisine: z.string().default("") }));
for (const kind of ["trains", "buses"]) register(`chatops_search_${kind}`, `search_${kind}`, z.object({ origin: text, destination: text, travel_date: z.string().default("") }));
await server.connect(new StdioServerTransport());
