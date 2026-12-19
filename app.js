const $ = selector => document.querySelector(selector);

const log = $("#log");
const promptBox = $("#prompt");
const state = $("#state");
const clock = $("#clock");
const date = $("#date");
const form = $("#form");

const conversationHistory = [];

let recognition = null;
let listening = false;

// ========================================
// 1. MESSAGE DISPLAY
// ========================================

function addMessage(who, text) {
  const el = document.createElement("div");

  el.className =
    "message " + (who === "YOU" ? "user" : "jarvis");

  const b = document.createElement("b");
  b.textContent = who;

  const p = document.createElement("p");
  p.textContent = text;

  el.append(b, p);
  log.append(el);

  log.scrollTop = log.scrollHeight;

  return el;
}

// ========================================
// 2. VOICE RESPONSE
// ========================================

function say(text) {
  if (!("speechSynthesis" in window)) return;

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang = "en-US";
  utterance.rate = 1;

  speechSynthesis.speak(utterance);
}

function reply(text, voice = true, elapsedTime = null) {
  const messageElement = addMessage("J.A.R.V.I.S.", text);

  if (elapsedTime !== null) {
    const timing = document.createElement("small");

    timing.textContent =
      "⏱ Response time: " + elapsedTime + " seconds";

    timing.style.display = "block";
    timing.style.marginTop = "8px";
    timing.style.opacity = "0.7";

    messageElement.append(timing);
  }

  state.textContent = "RESPONSE READY";

  if (voice) say(text);
}

// ========================================
// 3. LIVE DATE AND TIME
// ========================================

function updateClock() {
  const now = new Date();

  if (clock) {
    clock.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  if (date) {
    date.textContent = now.toLocaleDateString([], {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }
}

updateClock();

setInterval(updateClock, 1000);

// ========================================
// 4. CLOUDFLARE AI CONNECTION
// ========================================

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
          message: message,
          messages: conversationHistory
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      throw new Error(
        errorText || "AI request failed"
      );
    }

    let replyText = "";

    const messageElement = addMessage("J.A.R.V.I.S.", "");
    const paragraph = messageElement.querySelector("p");

    function addContent(content) {
      if (typeof content !== "string" || !content) return;

      replyText += content;
      paragraph.textContent = replyText;

      log.scrollTop = log.scrollHeight;
    }

    function extractContent(chunk) {
      return (
        chunk.response ??
        chunk.choices?.[0]?.delta?.content ??
        chunk.choices?.[0]?.message?.content ??
        ""
      );
    }

    // Handle ordinary JSON responses.

    const contentType =
      response.headers.get("content-type") || "";

    if (
      contentType.includes("application/json") &&
      !contentType.includes("text/event-stream")
    ) {
      const data = await response.json();

      addContent(extractContent(data));

    } else {

      // Handle streaming responses.

      if (!response.body) {
        throw new Error("Streaming is not supported.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";

      function processLine(line) {
        if (!line.startsWith("data:")) return;

        const payload = line.slice(5).trim();

        if (!payload || payload === "[DONE]") return;

        try {
          const chunk = JSON.parse(payload);

          addContent(extractContent(chunk));

        } catch (error) {
          console.warn("Stream parsing issue:", error);
        }
      }

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, {
          stream: true
        });

        const lines = buffer.split(/\r?\n/);

        buffer = lines.pop() || "";

        lines.forEach(processLine);
      }

      buffer += decoder.decode();

      if (buffer.trim()) {
        processLine(buffer.trim());
      }
    }

    if (!replyText.trim()) {
      throw new Error("The AI returned an empty response.");
    }

    // Save successful conversation.

    conversationHistory.push(
      {
        role: "user",
        content: message
      },
      {
        role: "assistant",
        content: replyText
      }
    );

    // Keep the last 20 messages.

    if (conversationHistory.length > 20) {
      conversationHistory.splice(
        0,
        conversationHistory.length - 20
      );
    }

    const elapsedTime = (
      (performance.now() - startTime) / 1000
    ).toFixed(2);

    const timing = document.createElement("small");

    timing.textContent =
      "⏱ Response time: " + elapsedTime + " seconds";

    timing.style.display = "block";
    timing.style.marginTop = "8px";
    timing.style.opacity = "0.7";

    messageElement.append(timing);

    state.textContent = "RESPONSE READY";

    say(replyText);

  } catch (error) {
    console.error("Cloudflare AI error:", error);

    reply(
      "I'm having trouble connecting to my AI brain. Please try again.",
      false
    );
  }
}

// ========================================
// 5. LOCAL COMMAND SYSTEM
// ========================================

function handle(raw) {
  const q = raw.trim();

  if (!q) return;

  addMessage("YOU", q);

  promptBox.value = "";

  const s = q.toLowerCase();

  let answer = "";

  if (/\b(time|clock)\b/.test(s)) {

    answer =
      "The time is " +
      new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      }) +
      ".";

  }

  else if (/\b(date|day|today)\b/.test(s)) {

    answer =
      "Today is " +
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      }) +
      ".";

  }

  else if (/\b(status|system)\b/.test(s)) {

    answer =
      "JARVIS core is online. Interface and local commands are operational. AI cloud connection is available for online requests.";

  }

  else if (/\bhelp\b/.test(s)) {

    answer =
      "You can ask me questions, check the time or date, open YouTube, search Google, or check system status.";

  }

  else if (s.includes("open youtube")) {

    answer = "Opening YouTube.";

    reply(answer);

    window.open(
      "https://www.youtube.com/",
      "_blank",
      "noopener"
    );

    return;

  }

  else if (s.startsWith("search google for ")) {

    const term = q.slice("search google for ".length);

    answer = "Searching Google for " + term + ".";

    reply(answer);

    window.open(
      "https://www.google.com/search?q=" +
      encodeURIComponent(term),
      "_blank",
      "noopener"
    );

    return;

  }

  else if (s.startsWith("search for ")) {

    const term = q.slice(11);

    answer = "Searching the web for " + term + ".";

    reply(answer);

    window.open(
      "https://www.google.com/search?q=" +
      encodeURIComponent(term),
      "_blank",
      "noopener"
    );

    return;

  }

  else if (
    /\bhello\b|\bhi jarvis\b|\bhey jarvis\b/.test(s)
  ) {

    answer =
      "Hello. JARVIS is ready. What can I do for you?";

  }

  else if (/\bwho are you\b/.test(s)) {

    answer =
      "I am JARVIS, your personal assistant. My interface and AI connection are ready.";

  }

  else {

    askCloudflare(q);

    return;
  }

  reply(answer);
}

// ========================================
// 6. MESSAGE SUBMISSION
// ========================================

form.addEventListener("submit", event => {

  // Prevent browser page refresh.

  event.preventDefault();

  handle(promptBox.value);

});

// ========================================
// 7. QUICK COMMAND BUTTONS
// ========================================

document.querySelectorAll("[data-command]").forEach(button => {

  button.addEventListener("click", () => {

    handle(button.dataset.command);

  });

});

// ========================================
// 8. CLEAR CONVERSATION
// ========================================

$("#clear").addEventListener("click", () => {

  log.innerHTML = "";

  conversationHistory.length = 0;

  addMessage(
    "J.A.R.V.I.S.",
    "Conversation cleared. Ready for your next command."
  );

  state.textContent = "AWAITING COMMAND";

});

// ========================================
// 9. VOICE RECOGNITION
// ========================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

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

  recognition.onresult = event => {

    const heard = event.results[0][0].transcript;

    promptBox.value = heard;

    handle(heard);

  };

  recognition.onerror = event => {

    reply(
      "Voice recognition error: " +
      event.error +
      ". You can type your command instead.",
      false
    );

  };

  recognition.onend = () => {

    listening = false;

    $("#mic").classList.remove("listening");

    $("#mic").innerHTML = "<span>🎙</span> TAP TO SPEAK";

    state.textContent = "AWAITING COMMAND";

  };

}

// ========================================
// 10. MICROPHONE BUTTON
// ========================================

$("#mic").addEventListener("click", () => {

  if (!recognition) {

    reply(
      "Speech recognition is not available in this browser. Try an updated Chrome browser, or type your command.",
      false
    );

    return;
  }

  if (listening) {

    recognition.stop();

    return;
  }

  try {

    recognition.start();

  } catch (error) {

    reply(
      "The microphone is busy. Please try again.",
      false
    );

  }

});

// ========================================
// 11. SERVICE WORKER
// ========================================

if ("serviceWorker" in navigator) {

  window.addEventListener("load", () => {

    navigator.serviceWorker
      .register("./sw.js")
      .catch(error => {
        console.warn("Service worker error:", error);
      });

  });

}

console.log("J.A.R.V.I.S. initialized successfully.");
