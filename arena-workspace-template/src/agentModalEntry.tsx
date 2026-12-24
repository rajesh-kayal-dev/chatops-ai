import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./agentModal.css";
import { AgentModal } from "./components/agent-modal";

/**
 * Lightweight bridge that mounts the React + Framer Motion AgentModal
 * inside the existing ChatOps page when the user clicks "Agent".
 */
function AgentModalHost() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener("chatops:open-agent-modal", handleOpen);
    return () => window.removeEventListener("chatops:open-agent-modal", handleOpen);
  }, []);

  const handleClose = () => {
    setIsOpen(false);
    window.dispatchEvent(
      new CustomEvent("chatops:agent-modal-result", {
        detail: { accepted: false },
      })
    );
  };

  const handleTryAgent = () => {
    setIsOpen(false);
    window.dispatchEvent(
      new CustomEvent("chatops:agent-modal-result", {
        detail: { accepted: true },
      })
    );
  };

  return (
    <AgentModal
      isOpen={isOpen}
      onClose={handleClose}
      onTryAgent={handleTryAgent}
    />
  );
}

const mountNode = document.getElementById("agent-modal-root");
if (mountNode) {
  createRoot(mountNode).render(
    <StrictMode>
      <AgentModalHost />
    </StrictMode>
  );
}
