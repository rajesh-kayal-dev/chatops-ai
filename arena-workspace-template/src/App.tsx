import { useState } from "react";
import { AgentModal, ChatAgentToggle, type AgentMode } from "./components/agent-modal";

/**
 * Standalone demo host for the Chat | Agent toggle and AgentModal.
 */
export default function App() {
  const [mode, setMode] = useState<AgentMode>("chat");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleModeChange = (nextMode: AgentMode) => {
    if (nextMode === "agent" && mode !== "agent") {
      setIsModalOpen(true);
      return;
    }
    setMode(nextMode);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#252523] p-6 text-[#ecebe6]">
      <h1 className="m-0 font-serif text-4xl font-normal tracking-tight text-[#f6f5f0]">
        Make <em className="italic">anything</em> happen
      </h1>

      <ChatAgentToggle mode={mode} onChange={handleModeChange} />

      <p className="text-xs text-[#a8a7a1]">
        Current mode: <span className="font-medium text-[#f6f5f0]">{mode === "agent" ? "Agent" : "Chat"}</span>
      </p>

      <AgentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onTryAgent={() => {
          setMode("agent");
          setIsModalOpen(false);
        }}
      />
    </div>
  );
}
