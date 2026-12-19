
const $ = s => document.querySelector(s);
const log = $("#log"), promptBox = $("#prompt"), state = $("#state");

const conversationHistory = [];

function addMessage(who, text) {
  const el = document.createElement("div");
  el.className = "message " + (who === "YOU" ? "user" : "jarvis");

  const b = document.createElement("b");
  b.textContent = who;

  const p = document.createElement("p");
  p.textContent = text;

  el.append(b, p);
  log.append(el);
  log.scrollTop = log.scrollHeight;

  return el;
}

function say(text) {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 1;
    speechSynthesis.speak(u);
  }
}

function reply(text, voice = true, elapsedTime = null) {
  const messageElement = addMessage("J.A.R.V.I.S.", text);

  if (elapsedTime !== null) {
    const timing = document.createElement("small");
    timing.textContent = "⏱ Response time: " + elapsedTime + " seconds";
    timing.style.display = "block";
    timing.style.marginTop = "8px";
    timing.style.opacity = "0.7";
    messageElement.append(timing);
  }

  state.textContent = "RESPONSE READY";

  if (voice) say(text);
}

function updateClock() {
  const d = new Date();
  $("#clock").textContent = d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });

  $("#date").textContent = d.toLocaleDateString([], {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

setInterval(updateClock, 1000);
updateClock();


async function askCloudflare(message) {
  state.textContent = "THINKING...";

  const startTime = performance.now();

  try {
    const response = await fetch(
      "https://royal-truth-130f.wizekay700.workers.dev",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message,
          messages: conversationHistory
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "AI request failed");
    }

    if (!response.body) {
      throw new Error("Streaming is not supported by this response.");
    }

    const messageElement = addMessage("J.A.R.V.I.S.", "");
    const paragraph = messageElement.querySelector("p");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let replyText = "";

    function processLine(line) {
      if (!line.startsWith("data:")) return;

      const payload = line.slice(5).trim();

      if (!payload || payload === "[DONE]") return;

      try {
        const chunk = JSON.parse(payload);

        const content =
          chunk.response ??
          chunk.choices?.[0]?.delta?.content ??
          chunk.choices?.[0]?.message?.content ??
          "";

        if (typeof content === "string" && content) {
          replyText += content;
          paragraph.textContent = replyText;
          log.scrollTop = log.scrollHeight;
        }
      } catch (error) {
        console.warn("Stream chunk parsing issue:", error);
      }
    }

    while (true) {
      const { value, done } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      lines.forEach(processLine);
    }

    buffer += decoder.decode();

    if (buffer.trim()) {
      processLine(buffer.trim());
    }

    if (!replyText) {
      throw new Error("The AI returned an empty response.");
    }

    const elapsedTime = (
      (performance.now() - startTime) / 1000
    ).toFixed(2);

    conversationHistory.push(
      { role: "user", content: message },
      { role: "assistant", content: replyText }
    );

    conversationHistory.splice(
      0,
      Math.max(0, conversationHistory.length - 20)
    );

    const timing = document.createElement("small");
    timing.textContent = "⏱ Response time: " + elapsedTime + " seconds";
    timing.style.display = "block";
    timing.style.marginTop = "8px";
    timing.style.opacity = "0.7";

    messageElement.append(timing);

    state.textContent = "RESPONSE READY";
    say(replyText);

  } catch (error) {
    console.error("Cloudflare streaming error:", error);

    reply(
      "I'm having trouble connecting to my AI brain. Please try again.",
      false
    );
  }
}


    conversationHistory.splice(
      0,
      Math.max(0, conversationHistory.length - 20)
    );

    reply(replyText, true, elapsedTime);

  } catch (error) {
    console.error("Cloudflare error:", error);
    reply("I'm having trouble connecting to my AI brain. Please try again.", false);
  }
}

function handle(raw) {
  const q = raw.trim();
  if (!q) return;

  addMessage("YOU", q);
  promptBox.value = "";

  const s = q.toLowerCase();
  let answer = "";

  if (/\b(time|clock)\b/.test(s)) {
    answer = "The time is " + new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    }) + ".";
  }

  else if (/\b(date|day|today)\b/.test(s)) {
    answer = "Today is " + new Date().toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    }) + ".";
  }

  else if (/\b(status|system)\b/.test(s)) {
    answer = "JARVIS core is online. Interface and local commands are operational. AI cloud connection is not configured yet.";
  }

  else if (/\bhelp\b/.test(s)) {
    answer = "You can ask for the time or date, check system status, open YouTube, or search Google. Full AI conversations will be enabled when a secure AI service is connected.";
  }

  else if (s.includes("open youtube")) {
    answer = "Opening YouTube.";
    reply(answer);
    window.open("https://www.youtube.com/", "_blank", "noopener");
    return;
  }

  else if (s.startsWith("search google for ")) {
    const term = q.slice("search google for ".length);
    answer = "Searching Google for " + term + ".";
    reply(answer);
    window.open("https://www.google.com/search?q=" + encodeURIComponent(term), "_blank", "noopener");
    return;
  }

  else if (s.startsWith("search for ")) {
    const term = q.slice(11);
    answer = "Searching the web for " + term + ".";
    reply(answer);
    window.open("https://www.google.com/search?q=" + encodeURIComponent(term), "_blank", "noopener");
    return;
  }

  else if (/\bhello\b|\bhi jarvis\b|\bhey jarvis\b/.test(s)) {
    answer = "Hello. JARVIS is ready. What can I do for you?";
  }

  else if (/\bwho are you\b/.test(s)) {
    answer = "I am JARVIS, your personal assistant interface. My local command systems are active.";
  }

  else {
    askCloudflare(q);
    return;
  }

  reply(answer);
}

$("#form").addEventListener("submit", e => {
  e.preventDefault();
  handle(promptBox.value);
});

document.querySelectorAll("[data-command]").forEach(b =>
  b.addEventListener("click", () => handle(b.dataset.command))
);

$("#clear").addEventListener("click", () => {
  log.innerHTML = "";
  conversationHistory.length = 0;
  addMessage("J.A.R.V.I.S.", "Conversation cleared. Ready for your next command.");
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let listening = false;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    listening = true;
    $("#mic").classList.add("listening");
    $("#mic").textContent = "● LISTENING…";
    state.textContent = "LISTENING FOR COMMAND";
  };

  recognition.onresult = e => {
    const heard = e.results[0][0].transcript;
    promptBox.value = heard;
    handle(heard);
  };

  recognition.onerror = e => {
    reply("Voice recognition error: " + e.error + ". You can type your command instead.", false);
  };

  recognition.onend = () => {
    listening = false;
    $("#mic").classList.remove("listening");
    $("#mic").innerHTML = "<span>🎙</span> TAP TO SPEAK";
    state.textContent = "AWAITING COMMAND";
  };
}

$("#mic").addEventListener("click", () => {
  if (!recognition) {
    reply("Speech recognition is not available in this browser. Try an updated Chrome browser, or type your command.", false);
    return;
  }

  if (listening) {
    recognition.stop();
    return;
  }

  try {
    recognition.start();
  } catch (e) {
    reply("The microphone is busy. Please try again.", false);
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js").catch(() => {})
  );
}
