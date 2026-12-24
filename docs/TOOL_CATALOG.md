# Reference tool contracts

Pinned reference: `rajesh-kayal-dev/chatops` revision
`18744add8a96390909e76b8ba8a5e23cc7cdbb91` (private, read using configured GitHub
access). Paths below are relative to that checkout. Original files are unmodified.

`backend/app/agents/graph.py` runs input → router → optional single tool → Gemini.
`nodes.py` uses a Gemini JSON router with keyword fallback; tool results are JSON
inside a grounded user prompt, with the last eight history messages. There is no
general iterative execution loop in the original graph. `mode` exists in agent
state, but not in the public chat request schema. Research is labeled coming soon.

Notation: `!` required, `?` optional/defaulted, `int` integer, all other text inputs
are strings. User identity is supplied by authenticated server context, never by
model arguments. All Google tools use the current user's stored OAuth credentials.

## Agent-facing names and Python execution

| Agent name in `nodes.py` | Python function | Inputs passed by router | Purpose |
| --- | --- | --- | --- |
| `web_search` | `agents/tools.py:web_search` | `query!` | Tavily live search |
| `flight_search` | `search_flights` | `origin!`, `destination!`, `departure_date!` | Duffel offers; codes uppercased, date default from router +7 days |
| `search_hotels` | `search_hotels` | `city!`, `check_in?=""`, `check_out?=""`, `budget?=""` | Tavily hotel links |
| `search_restaurants` | `search_restaurants` | `location!`, `cuisine?=""` | Tavily dining links |
| `search_trains` | `search_trains` | `origin!`, `destination!`, `travel_date?=""` | Tavily schedules plus official IRCTC link |
| `search_buses` | `search_buses` | `origin!`, `destination!`, `travel_date?=""` | Tavily routes plus KSRTC Swift/RedBus links |
| `movie_search` | `movie_search` | `movie_title!` (mapped to `query`) | Title search |
| `now_playing_movies` | `now_playing_movies` | none | Indian theatre listings |
| `popular_movies` | `discover_movies` | none (`category="popular"`) | Popular listings |
| `upcoming_movies` | `discover_movies` | none (`category="upcoming"`) | Upcoming listings |
| `malayalam_latest_movies` | `malayalam_movies` | none (`category="latest"`) | Malayalam discovery |
| `malayalam_popular_movies` | `malayalam_movies` | none (`category="popular"`) | Malayalam discovery |
| `malayalam_top_rated_movies` | `malayalam_movies` | none (`category="top_rated"`) | Malayalam discovery |
| `filtered_movies` | `discover_movies_filtered` | `language_code?: string|null`, `category?="latest"` | Language/category discovery |
| `movie_details` | `movie_details` after title→ID search | `movie_title!` | Runtime, genres, overview, rating, budget/revenue |
| `movie_credits` | `movie_credits` after title→ID search | `movie_title!` | Cast/director/writer/screenplay |
| `movie_videos` | `movie_videos` after title→ID search | `movie_title!` | YouTube trailers/teasers |
| `bookmyshow_movie_redirect` | `bookmyshow_movie_redirect` after TMDB verification | `movie_title!` | Verified official movie link, fallback official listing |
| `gmail_search` | `services/google_workspace_tools_service.py:gmail_search_messages` | `query?=""`, `max_results?:int=5` | Mail metadata/snippets |
| `gmail_draft` | `gmail_create_draft` | `to!`, `subject!`, `body!` | Create MIME text draft |
| `gmail_send` | `gmail_send_reply` | `to!`, `subject!`, `body!` | Send mail; Python function additionally supports `thread_id?:string` |
| `calendar_list` | `calendar_list_events` | `days_ahead?:int=7`, `max_results?:int=10` | Upcoming primary-calendar events |
| `calendar_create` | `calendar_create_event` | `summary!`, `start_iso!`, `end_iso!`, `description?=""`, `attendees?:string[]=[]` | Create event in Asia/Kolkata |
| `drive_search` | `drive_search_files` | `query?=""`, `max_results?:int=5` | Nontrashed filenames |
| `drive_read` | `drive_read_document` | `file_id!` | Google Docs/text body |

Other Python callable contracts: `search_flights` additionally accepts
`adults:int=1`, `cabin_class:string="economy"`; movie listing/discovery functions
accept `page:int=1`; details/credits/videos accept `movie_id:int`, rather than
the agent's title alias. `gmail_get_thread_text(user_id:int,thread_id:string)`
reads full thread text but is not selected by the original router.
`drive_read_document` also accepts `mime_type:string=""` (metadata lookup if empty).

`agents/tools.py:search_document_context(query:string, conversation_id:int=1,
user_id:int=0)` wraps RAG retrieval. Actual application routes supply user and
conversation IDs after ownership checks. Do not preserve the unsafe global
defaults in a new authenticated implementation.

## Provider endpoints, responses and errors

| Provider/function group | HTTP endpoint / auth | Reference response and processing |
| --- | --- | --- |
| Tavily web | SDK `TavilyClient.search`, equivalent `POST https://api.tavily.com/search`; API key | Basic search, 5 results; `{success,query,results:[{title,url,content,...}]}`; empty query or provider failure returns `{success:false,error}` |
| Hotel/dining/train/bus | Same Tavily API with domain-specific query | `{success,results:[{title,url,snippet}],...}` plus city/route/dates and `booking_mode`; missing route/city returns structured failure; no purchase or reservation |
| TMDB title search | `GET https://api.themoviedb.org/3/search/movie`; bearer token | Query, adult=false, en-US, page=1; top 5 normalized `{id,title,overview,release_date,rating,poster_path}` |
| TMDB now playing / categories | `GET /3/movie/now_playing`, `/popular`, `/upcoming`; bearer | en-IN, region=IN, page; listings and totals; invalid category rejected |
| TMDB language discovery | `GET /3/discover/movie`; bearer | Language, sort map (release/popularity/rating), vote threshold, page; original hardcodes cutoff 2026-12-31; top 10 results, original title/language |
| TMDB details/cast/videos | `GET /3/movie/{id}`, `/{id}/credits`, `/{id}/videos`; bearer | Details object; cast top 10 plus filtered crew; YouTube videos only. Title lookup failure prevents subsequent call. HTTP/network failures return `{success:false,error}` |
| BookMyShow | TMDB then Tavily `site:in.bookmyshow.com ...`; no BookMyShow credential | Only host `in.bookmyshow.com` or `.bookmyshow.com` accepted; fallback `https://in.bookmyshow.com/explore/movies`; `{success,movie_title,booking_url,booking_mode,message,tmdb_verified,tmdb_movie_id}`; final city selection/booking external |
| Duffel | `POST https://api.duffel.com/air/offer_requests?return_offers=true`; bearer, `Duffel-Version:v2` | `data.slices`, adult passengers, cabin; top 5 offers normalized airline/flight/from/to/times/price, `mode:"duffel_sandbox_test"`; missing key/invalid args/provider error gives structured failure. Never claims ticket/payment |
| Gmail search/thread | `GET https://gmail.googleapis.com/gmail/v1/users/me/messages`, `messages/{id}?format=metadata`, `threads/{id}?format=full`; user OAuth | Search limit 1–10; `{ok,count,emails:[{id,thread_id,from,subject,date,snippet}]}`. Thread recursively extracts text/plain, each body ≤3000 chars |
| Gmail draft/send | `POST .../users/me/drafts`, `.../users/me/messages/send`; user OAuth | Base64url MIME plain-text message; `{ok,draft_id,to,subject,message}` or `{ok,message_id,thread_id,to,subject}`; optional thread ID on send |
| Calendar | `GET/POST https://www.googleapis.com/calendar/v3/calendars/primary/events`; user OAuth | Listing range now..1–30 days, limit1–20, single events ordered by start; `{ok,count,events}`. Create dateTime/timeZone and optional attendees; `{ok,event_id,summary,start,end,html_link}` |
| Drive search | `GET https://www.googleapis.com/drive/v3/files`; user OAuth | Escaped name query + trashed=false, limit1–10; `{ok,files:[{id,name,mimeType,modifiedTime,webViewLink}]}` |
| Drive read | `GET /drive/v3/files/{id}` metadata then `/export?mimeType=text/plain` for Google Docs or `?alt=media` for text; user OAuth | `{ok,file_id,content}` ≤6000 chars. Other MIME types return `{ok:false,error:"unsupported_mime_type",message}` |
| RAG | Internal owner-scoped service, Gemini embedding/OCR | `{found,user_id,conversation_id,filename,matches,context}`; no docs returns found=false; context includes source/chunk/page references |

Google OAuth requires openid/email, gmail.readonly, gmail.compose,
calendar.events, drive.readonly. A disconnected Google account returns
`{ok:false,error:"google_not_connected",message}`. The original Google tool
service otherwise often lets provider exceptions propagate; the successor must
return sanitized errors rather than expose tokens or provider bodies. Network
timeouts in original tools are mostly 15 seconds (Duffel25).

## AI result handoff and MCP

`nodes.py:tool_node` records selected tool/args and its result, skipping duplicate
last calls. `gemini_node` serializes the result into a prompt: answer only from
tool data; do not invent prices, schedules, movie facts or completed bookings;
state missing data/errors; match user language. RAG context is included separately.
The successor can use native function-call/function-response contents for the
same data flow, preserving validated arguments and bounding iterations.

`backend/mcp_server.py` exposes these aliases: `chatops_web_search(query)`,
`chatops_movie_search(title)`, `chatops_now_playing_movies()`,
`chatops_discover_movies(category="popular")`,
`chatops_filtered_movies(language_code=null,category="latest")`,
`chatops_malayalam_movies(category="latest")`, `chatops_movie_details(movie_id)`,
`chatops_movie_credits(movie_id)`, `chatops_movie_videos(movie_id)`,
`chatops_bookmyshow_redirect(movie_title)`,
`chatops_search_flights(origin,destination,departure_date)`,
`chatops_search_hotels(city,check_in="",check_out="",budget="")`,
`chatops_search_restaurants(location,cuisine="")`,
`chatops_search_trains(origin,destination,travel_date="")`,
`chatops_search_buses(origin,destination,travel_date="")`.
These are wrappers of the functions above, not additional business capabilities.

Live authenticated tool execution is not established by source inspection. No
mail, calendar events, reservations or purchases were created while inspecting
the original application.
