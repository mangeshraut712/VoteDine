"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionInterface extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort?(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
}

const sampleCommands = [
  "Create a new room",
  "Find sushi restaurants",
  "Show analytics",
  "Add to calendar",
];

function commandDestination(transcript: string) {
  const command = transcript.trim().replace(/[.!?]+$/, "").trim();
  if (/^create a new room$/i.test(command)) return "/rooms";
  if (/^show analytics$/i.test(command)) return "/analytics";
  if (/^add to calendar$/i.test(command)) return "/calendar";

  const term = /^find (.+) restaurants?$/i.exec(command)?.[1]?.trim();
  if (term) return `/search?q=${encodeURIComponent(term)}`;
}

export default function VoiceAssistant() {
  const router = useRouter();
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [speechError, setSpeechError] = useState("");
  const active = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInterface | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const SpeechRecognitionClass = (
      window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInterface; webkitSpeechRecognition?: new () => SpeechRecognitionInterface }
    ).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInterface }).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRecognitionClass();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const result = Array.from(event.results)
        .map((item) => item[0]?.transcript ?? "")
        .join(" ");
      setTranscript(result.trim());

      // Continuous recognition repeats earlier results with each update.
      if (!active.current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const item = event.results[i];
        if (!item?.isFinal) continue;
        const destination = commandDestination(item[0]?.transcript ?? "");
        if (!destination) continue;
        active.current = false;
        setListening(false);
        recognition.stop();
        router.push(destination);
        break;
      }
    };

    const finish = () => {
      active.current = false;
      setListening(false);
    };
    recognition.onerror = (event) => {
      finish();
      const code = "error" in event ? event.error : undefined;
      if (code === "not-allowed") {
        setSpeechError("Voice access was denied. Check microphone permissions for this site, then try again.");
      } else if (code === "service-not-allowed") {
        setSpeechError("This browser blocked speech recognition. Check voice and microphone settings or try another browser.");
      } else if (code !== "aborted") {
        setSpeechError("Speech recognition stopped. Try listening again.");
      }
    };
    recognition.onend = finish;

    recognitionRef.current = recognition;
    return () => {
      recognitionRef.current = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      if (!active.current) return;
      active.current = false;
      // Leaving the page should discard any pending transcript.
      if (recognition.abort) recognition.abort();
      else recognition.stop();
    };
  }, [router]);

  const toggleListening = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      recognitionRef.current.stop();
      active.current = false;
      setListening(false);
    } else {
      setTranscript("");
      setSpeechError("");
      try {
        recognitionRef.current.start();
      } catch {
        setSpeechError("Listening could not start. Check microphone access and try again.");
        return;
      }
      active.current = true;
      setListening(true);
    }
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center">
          <Mic className="w-5 h-5 text-orange-500" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Voice Assistant</h3>
          <p className="text-sm text-gray-500">
            {!supported
              ? "Not supported in this browser"
              : listening
                ? "Listening..."
                : "Tap to speak a command"}
          </p>
        </div>
      </div>

      {/* Transcript Display */}
      <div className="p-4 bg-gray-50 rounded-xl mb-4 min-h-[60px] flex items-center" aria-live="polite">
        {transcript ? (
          <div className="flex min-w-0 items-center gap-2">
            <Volume2 className="w-4 h-4 shrink-0 text-orange-500" />
            <span className="min-w-0 [overflow-wrap:anywhere] text-gray-700">"{transcript}"</span>
          </div>
        ) : (
          <span className="text-gray-400 text-sm">
            Try: "{sampleCommands[0]}"
          </span>
        )}
      </div>

      {speechError && (
        <p role="alert" className="mb-4 text-sm text-red-700">{speechError}</p>
      )}

      {/* Controls */}
      <div className="flex items-center gap-3 mb-4">
        <Button
          onClick={toggleListening}
          disabled={!supported}
          className={`flex-1 ${listening
            ? "bg-red-500 hover:bg-red-600"
            : "bg-orange-500 hover:bg-orange-600"
            } text-white rounded-lg`}
        >
          {listening ? (
            <>
              <MicOff className="w-4 h-4 mr-2" />
              Stop Listening
            </>
          ) : (
            <>
              <Mic className="w-4 h-4 mr-2" />
              Start Listening
            </>
          )}
        </Button>
      </div>

      {/* Sample Commands */}
      <div className="flex flex-wrap gap-2">
        {sampleCommands.map((cmd) => (
          <span
            key={cmd}
            className="px-3 py-1.5 bg-gray-50 text-gray-600 text-xs rounded-full"
          >
            {cmd}
          </span>
        ))}
      </div>
    </div>
  );
}
