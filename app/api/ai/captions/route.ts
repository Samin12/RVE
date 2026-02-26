import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface WhisperWord {
  word: string;
  start: number;
  end: number;
}

interface CaptionWord {
  word: string;
  startMs: number;
  endMs: number;
  confidence: number;
}

interface Caption {
  text: string;
  startMs: number;
  endMs: number;
  timestampMs: number | null;
  confidence: number | null;
  words: CaptionWord[];
}

/**
 * Groups Whisper words into Caption segments based on:
 * - Sentence endings (punctuation: . ! ?)
 * - Pause gaps (silence > pauseThresholdMs between words)
 * - Max group size (avoid overly long captions)
 */
function groupWordsIntoCaptions(
  words: WhisperWord[],
  pauseThresholdMs: number = 500,
  maxWordsPerCaption: number = 12
): Caption[] {
  if (words.length === 0) return [];

  const captions: Caption[] = [];
  let currentGroup: CaptionWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const captionWord: CaptionWord = {
      word: w.word.trim(),
      startMs: Math.round(w.start * 1000),
      endMs: Math.round(w.end * 1000),
      confidence: 1.0,
    };
    currentGroup.push(captionWord);

    const nextWord = words[i + 1];
    const isSentenceEnd = /[.!?]$/.test(w.word.trim());
    const isPauseAfter = nextWord && (nextWord.start - w.end) > (pauseThresholdMs / 1000);
    const isGroupFull = currentGroup.length >= maxWordsPerCaption;

    if (isSentenceEnd || isPauseAfter || isGroupFull || i === words.length - 1) {
      captions.push({
        text: currentGroup.map(cw => cw.word).join(' '),
        startMs: currentGroup[0].startMs,
        endMs: currentGroup[currentGroup.length - 1].endMs,
        timestampMs: null,
        confidence: 1.0,
        words: currentGroup,
      });
      currentGroup = [];
    }
  }

  return captions;
}

export async function POST(request: NextRequest) {
  try {
    const { videoSrc, language = 'en', startTimeSec, endTimeSec } = await request.json();

    if (!videoSrc) {
      return NextResponse.json(
        { error: 'Video source is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured. Add OPENAI_API_KEY to your .env.local file.' },
        { status: 500 }
      );
    }

    // Fetch the video/audio file
    const mediaResponse = await fetch(videoSrc);
    if (!mediaResponse.ok) {
      return NextResponse.json(
        { error: `Failed to fetch media from URL: ${mediaResponse.statusText}` },
        { status: 400 }
      );
    }

    const mediaBuffer = await mediaResponse.arrayBuffer();
    const mediaSize = mediaBuffer.byteLength;

    // Whisper API has a 25MB file size limit
    if (mediaSize > 25 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File too large. Whisper API accepts files up to 25MB. Try a shorter clip or compressed audio.' },
        { status: 400 }
      );
    }

    // Determine file extension from URL or content type
    const contentType = mediaResponse.headers.get('content-type') || '';
    let extension = 'mp4';
    if (contentType.includes('audio/mpeg') || videoSrc.endsWith('.mp3')) extension = 'mp3';
    else if (contentType.includes('audio/wav') || videoSrc.endsWith('.wav')) extension = 'wav';
    else if (contentType.includes('video/webm') || videoSrc.endsWith('.webm')) extension = 'webm';
    else if (videoSrc.endsWith('.m4a')) extension = 'm4a';

    // Create a File object for the OpenAI SDK
    const file = new File(
      [mediaBuffer],
      `audio.${extension}`,
      { type: contentType || `video/${extension}` }
    );

    const openai = new OpenAI({ apiKey });

    // Call Whisper API with word-level timestamps
    const transcription = await openai.audio.transcriptions.create({
      file,
      model: 'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['word'],
      language,
    });

    // Extract words from the response
    let whisperWords: WhisperWord[] = (transcription as any).words || [];

    // If a time range was specified, filter words to that range and rebase timestamps
    const hasTimeRange = typeof startTimeSec === 'number' && typeof endTimeSec === 'number';
    if (hasTimeRange) {
      whisperWords = whisperWords
        .filter(w => w.start >= startTimeSec && w.end <= endTimeSec)
        .map(w => ({
          word: w.word,
          start: w.start - startTimeSec,
          end: w.end - startTimeSec,
        }));
    }

    if (whisperWords.length === 0) {
      return NextResponse.json({
        success: true,
        captions: [],
        language,
        duration: 0,
        message: 'No speech detected in the audio' + (hasTimeRange ? ' for the selected time range.' : '.'),
      });
    }

    // Group words into caption segments
    const captions = groupWordsIntoCaptions(whisperWords);

    // Calculate total duration
    const duration = whisperWords.length > 0
      ? whisperWords[whisperWords.length - 1].end
      : 0;

    return NextResponse.json({
      success: true,
      captions,
      language: (transcription as any).language || language,
      duration: Math.round(duration * 1000),
    });

  } catch (error: any) {
    console.error('Transcription error:', error);

    if (error?.status === 401) {
      return NextResponse.json(
        { error: 'Invalid OpenAI API key. Check your OPENAI_API_KEY in .env.local.' },
        { status: 401 }
      );
    }

    if (error?.status === 429) {
      return NextResponse.json(
        { error: 'OpenAI rate limit exceeded. Please try again in a moment.' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: error?.message || 'Failed to transcribe audio' },
      { status: 500 }
    );
  }
}
