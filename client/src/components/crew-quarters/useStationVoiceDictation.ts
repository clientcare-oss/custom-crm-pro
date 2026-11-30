import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

interface UseStationVoiceDictationOptions {
  onTranscript: (text: string) => void;
}

export function useStationVoiceDictation({ onTranscript }: UseStationVoiceDictationOptions) {
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const transcribeMutation = trpc.voice.transcribe.useMutation({
    onSuccess: (data) => {
      if (data.text) {
        onTranscriptRef.current(data.text);
      }
      setIsTranscribingVoice(false);
      setIsRecordingVoice(false);
    },
    onError: (err) => {
      toast.error(`Voice transcription failed: ${err.message}`);
      setIsTranscribingVoice(false);
      setIsRecordingVoice(false);
    },
  });

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore cleanup stop errors
        }
      }
    };
  }, []);

  const toggleVoiceMic = useCallback(async () => {
    if (isRecordingVoice) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Voice dictation is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (blob.size === 0) {
          setIsRecordingVoice(false);
          return;
        }
        setIsTranscribingVoice(true);
        const ab = await blob.arrayBuffer();
        const base64 = btoa(
          new Uint8Array(ab).reduce((acc, b) => acc + String.fromCharCode(b), "")
        );
        transcribeMutation.mutate({ audioBase64: base64, mimeType: "audio/webm" });
      };

      recorder.start(250);
      setIsRecordingVoice(true);
    } catch {
      toast.error("Microphone access denied or unavailable.");
      setIsRecordingVoice(false);
    }
  }, [isRecordingVoice, transcribeMutation]);

  return {
    isRecordingVoice,
    isTranscribingVoice,
    toggleVoiceMic,
  };
}
