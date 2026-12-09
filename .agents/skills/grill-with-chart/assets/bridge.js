function grillBridge(key) {
  function read() {
    if (typeof window.openai?.setWidgetState === "function") return window.openai.widgetState?.modelContent;
    try {
      return JSON.parse(window.localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  async function save(snapshot) {
    if (typeof window.openai?.setWidgetState === "function") {
      await window.openai.setWidgetState({modelContent: snapshot, privateContent: null});
      return "host";
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(snapshot));
      return "local";
    } catch {
      return "memory";
    }
  }

  async function submit(payload, title, instructions) {
    const serialized = JSON.stringify(payload, null, 2);
    if (typeof window.openai?.sendFollowUpMessage === "function") {
      await window.openai.sendFollowUpMessage({
        title,
        prompt: "Use $grill-with-chart. " + instructions + "\n\n" + serialized
      });
      return;
    }
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([serialized + "\n"], {type: "application/json"}));
    link.href = url;
    link.download = "grill-with-chart-" + payload.interview + (payload.round ? "-round-" + payload.round : "-design") + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {read, save, submit, canMessage: () => typeof window.openai?.sendFollowUpMessage === "function"};
}
