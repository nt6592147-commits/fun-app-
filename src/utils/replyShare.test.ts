import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REPLY_SHARE_INVITE,
  buildReplyShareCaption,
  createTemporaryReplyFile,
  detectShareCapabilities,
  describeShareOutcome,
  formatQuotedCardText,
  getReplyCardFilename,
  shareReplyWithCapabilities,
  wrapParagraphsWithHardBreak,
  type NavigatorShareLike,
} from './replyShare';

function makeDummyFile(name = 'card.jpg', type = 'image/jpeg'): File {
  return new File([new Uint8Array([255, 216, 255, 224])], name, { type });
}

describe('buildReplyShareCaption', () => {
  it('uses exact requested invite copy and real personal URL only', () => {
    const url = 'https://whisper-1.ai.studio/bluee';
    const result = buildReplyShareCaption(url);
    assert.equal(result.inviteLine, 'Send me something on Whisper 👀');
    assert.equal(result.inviteLine, DEFAULT_REPLY_SHARE_INVITE);
    assert.equal(result.url, url);
    assert.equal(result.caption, `Send me something on Whisper 👀\n${url}`);
  });

  it('never leaks message or reply text and trims whitespace', () => {
    const url = '  https://whisper.example.app/alex  ';
    const secretQuestion = 'Why do you keep ignoring my texts?';
    const secretReply = 'Only when I am asleep!';
    const result = buildReplyShareCaption(url, '  Ask me anything  ');
    assert.equal(result.caption, 'Ask me anything\nhttps://whisper.example.app/alex');
    assert.equal(result.caption.includes(secretQuestion), false);
    assert.equal(result.caption.includes(secretReply), false);
  });

  it('handles missing URL cleanly without trailing newline', () => {
    const result = buildReplyShareCaption('   ');
    assert.equal(result.url, '');
    assert.equal(result.caption, DEFAULT_REPLY_SHARE_INVITE);
  });
});

describe('formatQuotedCardText', () => {
  it('wraps message and reply cleanly in curly quotes without doubling outer quotes', () => {
    assert.equal(
      formatQuotedCardText('Why u love fucking ??\nHuh ?'),
      '“Why u love fucking ??\nHuh ?”'
    );
    assert.equal(
      formatQuotedCardText('"Respect the boldness, mysterious stranger."'),
      '“Respect the boldness, mysterious stranger.”'
    );
    assert.equal(formatQuotedCardText('“Already quoted”'), '“Already quoted”');
    assert.equal(formatQuotedCardText('   '), '');
  });
});

describe('getReplyCardFilename and createTemporaryReplyFile', () => {
  it('sanitizes symbols and matches mime extension cleanly', () => {
    assert.equal(getReplyCardFilename('@Blue_Star!'), 'whisper-blue_star-reply.png');
    assert.equal(getReplyCardFilename('@Blue_Star!', 'image/jpeg'), 'whisper-blue_star-reply.jpg');
    assert.equal(getReplyCardFilename('!!!', 'image/jpeg'), 'whisper-me-reply.jpg');
  });

  it('creates a temporary File matching Blob mime type', () => {
    const blob = new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' });
    const file = createTemporaryReplyFile(blob, 'bluee');
    assert.equal(file.name, 'whisper-bluee-reply.jpg');
    assert.equal(file.type, 'image/jpeg');
  });
});

describe('wrapParagraphsWithHardBreak', () => {
  const charMeasure = (s: string) => s.length * 10;

  it('wraps short and multi-paragraph text without losing words', () => {
    const lines = wrapParagraphsWithHardBreak(
      'First line here\n\nSecond paragraph has more words than fit',
      120,
      charMeasure
    );
    assert.ok(lines.length >= 4);
    assert.equal(lines.join(' '), 'First line here Second paragraph has more words than fit');
    for (const line of lines) {
      assert.ok(charMeasure(line) <= 120, `Line exceeded maxWidth: "${line}"`);
    }
  });

  it('breaks an oversized unspaced word so it never overflows maxWidth', () => {
    const huge = 'supercalifragilisticexpialidocious';
    const lines = wrapParagraphsWithHardBreak(huge, 80, charMeasure);
    assert.ok(lines.length >= 4);
    assert.equal(lines.join(''), huge);
    for (const line of lines) {
      assert.ok(charMeasure(line) <= 80, `Chunk exceeded maxWidth: "${line}"`);
    }
  });
});

describe('detectShareCapabilities', () => {
  it('handles missing navigator or share API', () => {
    assert.deepEqual(detectShareCapabilities(undefined, makeDummyFile()), {
      supportsWebShare: false,
      supportsFileShare: false,
    });
    assert.deepEqual(detectShareCapabilities({}, makeDummyFile()), {
      supportsWebShare: false,
      supportsFileShare: false,
    });
  });

  it('handles missing canShare or throwing canShare safely', () => {
    const file = makeDummyFile();
    assert.deepEqual(detectShareCapabilities({ share: async () => {} }, file), {
      supportsWebShare: true,
      supportsFileShare: false,
    });
    assert.deepEqual(
      detectShareCapabilities(
        {
          share: async () => {},
          canShare: () => {
            throw new Error('unsupported');
          },
        },
        file
      ),
      { supportsWebShare: true, supportsFileShare: false }
    );
  });

  it('detects file sharing when canShare returns true', () => {
    const file = makeDummyFile();
    assert.deepEqual(
      detectShareCapabilities(
        {
          share: async () => {},
          canShare: (data) => Boolean(data?.files?.length),
        },
        file
      ),
      { supportsWebShare: true, supportsFileShare: true }
    );
  });
});

describe('shareReplyWithCapabilities', () => {
  it('shares ONLY files and caption text in one single call (no title, no url)', async () => {
    const file = makeDummyFile();
    const caption = 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee';
    const calls: ShareData[] = [];
    const nav: NavigatorShareLike = {
      canShare: () => true,
      share: async (data) => {
        calls.push(data);
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption,
      nav,
    });
    assert.equal(result.status, 'shared_file_and_caption');
    assert.equal(calls.length, 1);
    assert.deepEqual(Object.keys(calls[0]).sort(), ['files', 'text']);
    assert.equal(calls[0].files?.[0], file);
    assert.equal(calls[0].text, caption);
    assert.equal(calls[0].title, undefined);
    assert.equal(calls[0].url, undefined);
  });

  it('does NOT open a second share dialog if combined share rejects with an error', async () => {
    const file = makeDummyFile();
    const calls: ShareData[] = [];
    const nav: NavigatorShareLike = {
      canShare: () => true,
      share: async (data) => {
        calls.push(data);
        const err = new Error('A share operation is already in progress');
        err.name = 'InvalidStateError';
        throw err;
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption: 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee',
      nav,
    });
    assert.equal(result.status, 'error');
    assert.equal(calls.length, 1);
  });

  it('falls back to ONE file-only call only when canShare explicitly rejects text+files', async () => {
    const file = makeDummyFile();
    const calls: ShareData[] = [];
    const nav: NavigatorShareLike = {
      canShare: (data) => !data?.text,
      share: async (data) => {
        calls.push(data);
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption: 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee',
      nav,
    });
    assert.equal(result.status, 'shared_file_only');
    assert.equal(calls.length, 1);
    assert.deepEqual(Object.keys(calls[0]), ['files']);
    assert.equal(calls[0].files?.[0], file);
  });

  it('returns cancelled on AbortError without retrying', async () => {
    const file = makeDummyFile();
    let count = 0;
    const nav: NavigatorShareLike = {
      canShare: () => true,
      share: async () => {
        count += 1;
        const err = new Error('User cancelled');
        err.name = 'AbortError';
        throw err;
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption: 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee',
      nav,
    });
    assert.equal(result.status, 'cancelled');
    assert.equal(count, 1);
  });

  it('returns unsupported when file sharing is unavailable', async () => {
    const file = makeDummyFile();
    const nav: NavigatorShareLike = {
      canShare: () => false,
      share: async () => {
        throw new Error('should not be called');
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption: 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee',
      nav,
    });
    assert.equal(result.status, 'unsupported');
  });

  it('returns error on unexpected rejection during file-only share', async () => {
    const file = makeDummyFile();
    const nav: NavigatorShareLike = {
      canShare: (data) => !data?.text,
      share: async () => {
        throw new Error('Share sheet crashed');
      },
    };
    const result = await shareReplyWithCapabilities({
      file,
      caption: 'Send me something on Whisper 👀\nhttps://whisper-1.ai.studio/bluee',
      nav,
    });
    assert.equal(result.status, 'error');
    assert.equal(result.errorMessage, 'Share sheet crashed');
  });
});

describe('describeShareOutcome', () => {
  it('returns honest, distinct copy for every status', () => {
    assert.match(describeShareOutcome('shared_file_and_caption', 'WhatsApp'), /WhatsApp/);
    assert.match(describeShareOutcome('shared_file_only'), /without the caption/i);
    assert.equal(describeShareOutcome('cancelled'), '');
    assert.match(describeShareOutcome('unsupported'), /does not support direct image sharing/i);
    assert.match(describeShareOutcome('error'), /Could not open/i);
  });
});
