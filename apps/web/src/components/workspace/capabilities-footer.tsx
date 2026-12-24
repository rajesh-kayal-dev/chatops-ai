"use client";

export type CapAction =
  | "top"
  | "build"
  | "agent"
  | "image"
  | "plugins"
  | "api"
  | "models"
  | "voice"
  | "apps"
  | "github";

export type InfoModalType = "about" | "terms" | "privacy" | "cookies";

interface CapabilitiesFooterProps {
  resolvedTheme: "dark" | "light";
  onCapAction: (action: CapAction) => void;
  onInfoModal: (info: InfoModalType) => void;
  onSupportAction: (kind: "help" | "bugs") => void;
  onSocial: (network: string) => void;
}

export function CapabilitiesFooter({
  resolvedTheme,
  onCapAction,
  onInfoModal,
  onSupportAction,
  onSocial,
}: CapabilitiesFooterProps) {
  return (
    <>
      <section
        className="cap-section"
        id="capabilities-section"
        aria-label="ChatOps platform capabilities"
      >
        <div className="cap-inner">
          <h2 className="cap-heading">The all-in-one AI platform</h2>

          <div className="cap-grid-3">
            {/* Card 1: Build websites and apps */}
            <article className="cap-card">
              <div className="cap-visual cap-visual-build" aria-hidden="true">
                <div className="cap-mock-browser">
                  <div className="cap-mock-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="cap-mock-bakery">
                    <div className="cap-bakery-copy">
                      <span className="cap-bakery-title">
                        Fresh bread,
                        <br />
                        baked daily.
                      </span>
                      <div className="cap-bakery-btns">
                        <span className="cap-bakery-pill-yellow">SEE MENU</span>
                        <span className="cap-bakery-pill-outline">ORDER NOW</span>
                      </div>
                    </div>
                    <div className="cap-bakery-photo" />
                  </div>
                </div>
              </div>
              <h3 className="cap-card-title">Build websites and apps</h3>
              <p className="cap-card-desc">
                Fully functional websites from a single prompt, no wireframes needed.
              </p>
              <button
                type="button"
                className="cap-card-link"
                data-cap-action="build"
                onClick={() => onCapAction("build")}
              >
                <span>Start building</span>
                <span className="cap-arrow-circle" aria-hidden="true">
                  →
                </span>
              </button>
            </article>

            {/* Card 2: Use agents to get work done */}
            <article className="cap-card">
              <div className="cap-visual cap-visual-agent" aria-hidden="true">
                <div className="cap-mock-tasks">
                  <div className="cap-mock-label">task list</div>
                  <div className="cap-mock-task-row">
                    <span className="cap-chk cap-chk-green">✓</span>
                    <i />
                  </div>
                  <div className="cap-mock-task-row">
                    <span className="cap-chk cap-chk-green">✓</span>
                    <i />
                  </div>
                  <div className="cap-mock-task-row">
                    <span className="cap-chk cap-chk-amber">✓</span>
                    <i />
                  </div>
                  <div className="cap-mock-task-row">
                    <span className="cap-chk cap-chk-spin" />
                    <i />
                  </div>
                </div>
                <div className="cap-mock-timeline">
                  <div className="cap-mock-label">timeline</div>
                  <div className="cap-gantt-bar cap-gantt-1" />
                  <div className="cap-gantt-bar cap-gantt-2" />
                  <div className="cap-gantt-bar cap-gantt-3" />
                </div>
              </div>
              <h3 className="cap-card-title">Use agents to get work done</h3>
              <p className="cap-card-desc">
                Powerful agentic capabilities to help tackle the most ambitious projects.
              </p>
              <button
                type="button"
                className="cap-card-link"
                data-cap-action="agent"
                onClick={() => onCapAction("agent")}
              >
                <span>Use agents</span>
                <span className="cap-arrow-circle" aria-hidden="true">
                  →
                </span>
              </button>
            </article>

            {/* Card 3: Create and edit images */}
            <article className="cap-card">
              <div className="cap-visual cap-visual-images" aria-hidden="true">
                <div className="cap-polaroid cap-polaroid-left">
                  <span className="cap-pol-tag">PORTRAIT</span>
                  <div className="cap-pol-art-1" />
                </div>
                <div className="cap-polaroid cap-polaroid-right">
                  <span className="cap-pol-tag">LANDSCAPE</span>
                  <div className="cap-pol-art-2" />
                </div>
              </div>
              <h3 className="cap-card-title">Create and edit images</h3>
              <p className="cap-card-desc">
                Bring your ideas to life, from simple images to interactive worlds.
              </p>
              <button
                type="button"
                className="cap-card-link"
                data-cap-action="image"
                onClick={() => onCapAction("image")}
              >
                <span>Create something</span>
                <span className="cap-arrow-circle" aria-hidden="true">
                  →
                </span>
              </button>
            </article>
          </div>

          {/* Wide Feature Band: Tools & Integrations */}
          <div className="cap-feature-band">
            <div className="cap-feature-copy">
              <h2 className="cap-feature-title">
                Bring your tools with you and let agents do the work
              </h2>
              <p className="cap-feature-desc">
                Bring your everyday tools (like Vercel, Supabase, Linear, Google and
                more) right into ChatOps to get more done.
              </p>
              <button
                type="button"
                className="btn btn-outline cap-feature-btn"
                data-cap-action="plugins"
                onClick={() => onCapAction("plugins")}
              >
                Connect your apps
              </button>
            </div>
            <div className="cap-feature-art cap-tools-art" aria-hidden="true">
              <div className="cap-tool-chip">
                <span className="cap-chip-ico cap-ico-notion">N</span>
                <span>
                  Export this summary to a new doc called, &ldquo;Q3 Planning&rdquo;
                </span>
              </div>
              <div className="cap-tool-chip">
                <span className="cap-chip-ico cap-ico-drive">▲</span>
                <span>
                  Upload these files to a new folder called, &ldquo;Spring Campaign&rdquo;
                </span>
              </div>
              <div className="cap-tool-chip">
                <span className="cap-chip-ico cap-ico-gmail">M</span>
                <span>
                  Find emails from my accountant titled, &ldquo;Taxes&rdquo;
                </span>
              </div>
              <div className="cap-tool-chip">
                <span className="cap-chip-ico cap-ico-cal">31</span>
                <span>
                  Set a standup meeting every morning at 9am for the team
                </span>
              </div>
              <div className="cap-tool-chip">
                <span className="cap-chip-ico cap-ico-linear">●</span>
                <span>Please tackle this ticket: linear.app/issue/OPS-42</span>
              </div>
            </div>
          </div>

          {/* Split Band: Latest Models */}
          <div className="cap-split-band">
            <div className="cap-models-art" aria-hidden="true">
              <div className="cap-models-card">
                <div className="cap-models-search">Search models</div>
                <div className="cap-models-row">
                  <span className="cap-dot-warm" />
                  Helios Pro
                </div>
                <div className="cap-models-row">
                  <span className="cap-dot-blue" />
                  Solstice 4
                </div>
                <div className="cap-models-row">
                  <span className="cap-dot-green" />
                  Aurora Code
                </div>
                <div className="cap-models-row">
                  <span className="cap-dot-violet" />
                  Meridian Fast
                </div>
              </div>
            </div>
            <div className="cap-feature-copy">
              <h2 className="cap-feature-title">
                Access the latest models in one single place
              </h2>
              <p className="cap-feature-desc">
                Compare reasoning, coding, and fast-response models seamlessly inside
                a single workspace without switching tabs.
              </p>
              <button
                type="button"
                className="btn btn-outline cap-feature-btn"
                data-cap-action="models"
                onClick={() => onCapAction("models")}
              >
                Explore models
              </button>
            </div>
          </div>

          {/* More from ChatOps */}
          <div className="cap-more-block">
            <h2 className="cap-more-heading">More from ChatOps</h2>
            <div className="cap-grid-3">
              <button
                type="button"
                className="cap-more-card"
                data-cap-action="plugins"
                onClick={() => onCapAction("plugins")}
              >
                <div className="cap-visual cap-visual-chart" aria-hidden="true">
                  <div className="cap-chart-box">
                    <span className="cap-chart-label">Workspace Activity</span>
                    <svg viewBox="0 0 220 96" className="cap-chart-svg" fill="none">
                      <path
                        d="M8 78 L52 56 L96 62 L140 34 L182 40 L212 18"
                        stroke="#4ea8f5"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8 84 L52 72 L96 58 L140 52 L182 28 L212 24"
                        stroke="#34a853"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8 68 L52 66 L96 46 L140 48 L182 32 L212 30"
                        stroke="#9b72f6"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </div>
                <h3 className="cap-card-title">Explore Plugins</h3>
                <p className="cap-card-desc">
                  Connect Gmail, Calendar, Drive, and real-time search.
                </p>
              </button>

              <button
                type="button"
                className="cap-more-card"
                data-cap-action="api"
                onClick={() => onCapAction("api")}
              >
                <div className="cap-visual cap-visual-api" aria-hidden="true">
                  <div className="cap-api-lockup">
                    <span>ChatOps</span>
                    <span className="cap-api-pill">← API →</span>
                  </div>
                </div>
                <h3 className="cap-card-title">Try the ChatOps API</h3>
                <p className="cap-card-desc">
                  Access leading AI models through one reliable endpoint.
                </p>
              </button>

              <button
                type="button"
                className="cap-more-card"
                data-info-modal="about"
                onClick={() => onInfoModal("about")}
              >
                <div className="cap-visual cap-visual-about" aria-hidden="true">
                  <div className="cap-about-frame">
                    <img
                      src="/assets/chatops-logo.svg"
                      alt=""
                      width={28}
                      height={28}
                    />
                    <span>ChatOps</span>
                  </div>
                </div>
                <h3 className="cap-card-title">About Us</h3>
                <p className="cap-card-desc">
                  Learn how we&apos;re building a calmer AI workspace.
                </p>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full 5-Column Site Footer */}
      <footer className="site-footer" aria-label="ChatOps footer">
        <div className="site-footer-inner">
          <div className="footer-cols">
            <div className="footer-col">
              <h4 className="footer-col-title">USE CASES</h4>
              <button type="button" className="footer-link" data-cap-action="top" onClick={() => onCapAction("top")}>Chat with AI</button>
              <button type="button" className="footer-link" data-cap-action="build" onClick={() => onCapAction("build")}>Build Apps &amp; Websites</button>
              <button type="button" className="footer-link" data-cap-action="agent" onClick={() => onCapAction("agent")}>Agent Workflows</button>
              <button type="button" className="footer-link" data-cap-action="plugins" onClick={() => onCapAction("plugins")}>Search the Web</button>
              <button type="button" className="footer-link" data-cap-action="image" onClick={() => onCapAction("image")}>Generate Images</button>
              <button type="button" className="footer-link" data-cap-action="voice" onClick={() => onCapAction("voice")}>Voice Mode</button>
              <button type="button" className="footer-link" data-cap-action="models" onClick={() => onCapAction("models")}>Choose Any Model</button>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">CAPABILITIES</h4>
              <button type="button" className="footer-link" data-cap-action="agent" onClick={() => onCapAction("agent")}>Background Agents</button>
              <button type="button" className="footer-link" data-cap-action="build" onClick={() => onCapAction("build")}>Code Mode</button>
              <button type="button" className="footer-link" data-cap-action="image" onClick={() => onCapAction("image")}>Image Generation</button>
              <button type="button" className="footer-link" data-cap-action="voice" onClick={() => onCapAction("voice")}>Voice Assistant</button>
              <button type="button" className="footer-link" data-cap-action="plugins" onClick={() => onCapAction("plugins")}>App Plugins</button>
              <button type="button" className="footer-link" data-cap-action="api" onClick={() => onCapAction("api")}>Unified API</button>
              <button type="button" className="footer-link" data-cap-action="models" onClick={() => onCapAction("models")}>Model Routing</button>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">COMPANY</h4>
              <button type="button" className="footer-link" data-info-modal="about" onClick={() => onInfoModal("about")}>About Us</button>
              <button type="button" className="footer-link" data-cap-action="api" onClick={() => onCapAction("api")}>ChatOps API</button>
              <button type="button" className="footer-link" data-cap-action="apps" onClick={() => onCapAction("apps")}>Get Apps &amp; Extension</button>
              <button type="button" className="footer-link" data-cap-action="github" onClick={() => onCapAction("github")}>Source Code</button>
              <button type="button" className="footer-link" data-cap-action="plugins" onClick={() => onCapAction("plugins")}>Integrations</button>
              <button type="button" className="footer-link" data-support-action="help" onClick={() => onSupportAction("help")}>Help Center</button>
              <button type="button" className="footer-link" data-support-action="bugs" onClick={() => onSupportAction("bugs")}>Report a Bug</button>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">LEGAL</h4>
              <button type="button" className="footer-link" data-info-modal="terms" onClick={() => onInfoModal("terms")}>Terms of Use</button>
              <button type="button" className="footer-link" data-info-modal="privacy" onClick={() => onInfoModal("privacy")}>Privacy Policy</button>
              <button type="button" className="footer-link" data-info-modal="cookies" onClick={() => onInfoModal("cookies")}>Cookies</button>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">FOLLOW</h4>
              <button type="button" className="footer-link" data-cap-action="github" onClick={() => onCapAction("github")}>GitHub</button>
              <button type="button" className="footer-link" data-social="X" onClick={() => onSocial("X")}>X</button>
              <button type="button" className="footer-link" data-social="LinkedIn" onClick={() => onSocial("LinkedIn")}>LinkedIn</button>
              <button type="button" className="footer-link" data-social="YouTube" onClick={() => onSocial("YouTube")}>YouTube</button>
              <button type="button" className="footer-link" data-social="Discord" onClick={() => onSocial("Discord")}>Discord</button>
            </div>
          </div>

          <div className="footer-bottom">
            <div className="footer-brand">
              <img
                src={
                  resolvedTheme === "light"
                    ? "/assets/chatops-logo-light.svg"
                    : "/assets/chatops-logo.svg"
                }
                alt=""
                width={18}
                height={18}
              />
              <span>ChatOps</span>
            </div>
            <span className="footer-copy">&copy; ChatOps 2026</span>
          </div>
        </div>
      </footer>
    </>
  );
}
