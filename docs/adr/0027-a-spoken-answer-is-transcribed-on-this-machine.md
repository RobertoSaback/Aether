# A spoken answer is turned into text on this machine, and the recording is not kept

In Recall the user may speak an answer instead of typing it. The browser records it, the server writes the recording
to a temporary folder outside the Vault, runs faster-whisper on it with the Python environment and the "small" model
the video-lesson skill already installed, and deletes the folder. The text goes back to the box, where the user reads
and corrects it before it is judged; it is the text that is judged and kept, never the audio. The transcriber runs with
the Hugging Face hub offline, so the recording does not leave the machine, and the Question goes with it as a hint for
the technical words.

## Considered options

- **The speech recognition of the browser** (the Web Speech API). Simpler, but in Chrome it sends the audio to Google's
  servers, and the user's voice explaining what they know is personal.
- **Judging the audio itself.** The judge would need a model that listens; the text is what the rubric is about, and
  reading it first lets the user fix a word the transcriber got wrong.
- **A model of its own for Aether.** A second copy of the same model on disk; the one of the video-lesson skill is
  already there, and without it the page simply offers no microphone.

## Consequences

- The microphone is offered only when the skill's Python environment, its model and ffmpeg are present.
- One recording is transcribed at a time, for up to two minutes; a recording is at most three minutes and 8 MB.
- ffmpeg decodes the recording before the model sees it: the PyAV that faster-whisper would open it with is not always
  a version that works with it.
- On this machine 8.5 seconds of Portuguese took about 5 seconds and came back word for word.

## Later: a spoken message in the chat

The chat has the same microphone, beside the send button. The recording goes to `/api/voice/transcribe`, the same
transcriber turns it into text, and the text is put in the message box for the user to read and send; nothing is sent
to the agent by voice alone. The page shows the microphone only when the server says the transcriber can run.

