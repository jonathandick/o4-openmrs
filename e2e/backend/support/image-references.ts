// Reading image names out of compose files and Dockerfiles, for scenario 6 of
// specs/prefilled-test-backend.md ("Everything is pinned"). Text in, findings out: no Docker,
// no network, no files. Unit tests are in image-references.unit.ts.
//
// The repo has no YAML library and the checks may not add one, so the compose reader is a
// small line reader. It is deliberately strict: anything it cannot read as a plain
// `name@sha256:...` counts as not pinned.

/** `name@sha256:...` or `name:tag@sha256:...` (the spec's "carries a digest"). */
const pinnedReference =
  /^(?<name>[a-z0-9]+(?:[._-]+[a-z0-9]+)*(?::[0-9]+)?(?:\/[a-z0-9]+(?:[._-]+[a-z0-9]+)*)*)(?::(?<tag>[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}))?@(?<digest>sha256:[a-f0-9]{64})$/;

export interface PinnedReference {
  name: string;
  /** Present only when the image is written as `name:tag@sha256:...`. */
  tag: string | null;
  /** `sha256:` and 64 hexadecimal characters. */
  digest: string;
}

/** The parts of an image written with a digest, or null if it does not carry one. */
export function parsePinnedReference(image: string): PinnedReference | null {
  const groups = pinnedReference.exec(image)?.groups;
  if (groups === undefined) return null;
  const { name, tag, digest } = groups;
  if (name === undefined || digest === undefined) return null;
  return { name, tag: tag ?? null, digest };
}

export function carriesDigest(image: string): boolean {
  return parsePinnedReference(image) !== null;
}

/**
 * The image's name without tag or digest, for matching two mentions of the same image.
 * `ghcr.io/x/y:1@sha256:..` -> `ghcr.io/x/y`; `localhost:5000/y:1` -> `localhost:5000/y`.
 */
export function imageName(image: string): string {
  const withoutDigest = image.split('@')[0] ?? '';
  const lastSlash = withoutDigest.lastIndexOf('/');
  const lastColon = withoutDigest.lastIndexOf(':');
  return lastColon > lastSlash ? withoutDigest.slice(0, lastColon) : withoutDigest;
}

// ---------------------------------------------------------------------------------------
// Compose files

export interface ComposeImage {
  /** 1-based line number. */
  line: number;
  /** The image exactly as written, without quotes. Empty if the line gives no value. */
  image: string;
  /** The service the line belongs to, when it sits under the top-level `services:`. */
  service: string | null;
}

/** Remove a YAML comment: a `#` at the start of the line or after a space, outside quotes. */
function stripYamlComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const char = line.charAt(i);
    if (quote !== null) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '#' && (i === 0 || /\s/.test(line.charAt(i - 1)))) {
      return line.slice(0, i);
    }
  }
  return line;
}

const yamlKey = /^\s*(?:-\s+)?(?:"([^"]+)"|'([^']+)'|([^\s"'#{}[\],:][^:]*?))\s*:(?:\s|$)/;
// `image:` as the first key on a line, or as a key inside `{ ... }` on one line.
const imageKey =
  /(?:^\s*(?:-\s+)?|[{,]\s*)["']?image["']?\s*:[ \t]*(?:"([^"]*)"|'([^']*)'|([^\s,}]+))?/g;

function keyOf(line: string): string | null {
  const match = yamlKey.exec(line);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

/** True if the text has a top-level `services:` key, which is what makes a compose file. */
export function hasTopLevelServices(text: string): boolean {
  return text.split(/\r?\n/).some((line) => /^(?:services|"services"|'services')\s*:/.test(line));
}

/** Every `image:` in a compose file, in order, with the service it belongs to. */
export function composeImages(text: string): ComposeImage[] {
  const found: ComposeImage[] = [];
  let topLevelKey: string | null = null;
  let serviceIndent: number | null = null;
  let service: string | null = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = stripYamlComment(raw).trimEnd();
    if (line.trim() === '') return;
    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      topLevelKey = keyOf(line);
      serviceIndent = null;
      service = null;
    } else if (topLevelKey === 'services') {
      serviceIndent ??= indent;
      if (indent <= serviceIndent) service = keyOf(line);
    }

    for (const match of line.matchAll(imageKey)) {
      found.push({
        line: index + 1,
        image: match[1] ?? match[2] ?? match[3] ?? '',
        service: topLevelKey === 'services' ? service : null,
      });
    }
  });
  return found;
}

/** The image of one service, or null if the service or its `image:` cannot be found. */
export function serviceImage(text: string, service: string): string | null {
  const images = composeImages(text).filter((found) => found.service === service);
  // More than one `image:` under one service is not something this reader understands.
  return images.length === 1 ? (images[0]?.image ?? null) : null;
}

// ---------------------------------------------------------------------------------------
// Dockerfiles

export interface DockerfileImage {
  /** 1-based line number of the instruction's first line. */
  line: number;
  /** The image exactly as written. */
  image: string;
  /** Where in the Dockerfile the image is named. */
  where: 'FROM' | 'COPY --from' | 'RUN --mount from' | '# syntax';
}

interface Instruction {
  line: number;
  text: string;
}

/** Instructions with `\` continuation lines joined, comments and blank lines dropped. */
function instructions(text: string): Instruction[] {
  const result: Instruction[] = [];
  let current: Instruction | null = null;
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line.startsWith('#')) continue; // comments are dropped, also inside a continuation
    if (line === '' && current === null) continue;
    const continues = line.endsWith('\\');
    const part = continues ? line.slice(0, -1).trim() : line;
    if (current === null) current = { line: index + 1, text: part };
    else current.text = `${current.text} ${part}`.trim();
    if (!continues) {
      if (current.text !== '') result.push(current);
      current = null;
    }
  }
  if (current !== null) result.push(current);
  return result;
}

/**
 * Every image a Dockerfile names. `FROM x AS build` records `build` as a stage, and a later
 * `FROM build` or `COPY --from=build` refers to that stage, not to an image. `FROM scratch`
 * is Docker's empty starting point, not an image, and cannot have a digest.
 *
 * Besides `FROM`, a Dockerfile can name an image in three other places: `COPY --from=image`,
 * `RUN --mount=...,from=image`, and a `# syntax=image` line at the top. Scenario 6 says
 * "every image named in ... a Dockerfile", so they are reported too.
 */
export function dockerfileImages(text: string): DockerfileImage[] {
  const found: DockerfileImage[] = [];
  const stages = new Set<string>();
  const isStage = (name: string): boolean => /^\d+$/.test(name) || stages.has(name.toLowerCase());

  // `# syntax=` only counts before the first instruction.
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (line === '') continue;
    if (!line.startsWith('#')) break;
    const syntax = /^#\s*syntax\s*=\s*(\S+)/i.exec(line);
    if (syntax?.[1] !== undefined) {
      found.push({ line: index + 1, image: syntax[1], where: '# syntax' });
    }
  }

  for (const instruction of instructions(text)) {
    const [keyword = '', ...rest] = instruction.text.split(/\s+/);
    const name = keyword.toUpperCase();

    if (name === 'FROM') {
      const words = rest.filter((word) => !word.startsWith('--'));
      const image = words[0] ?? '';
      if (!isStage(image) && image.toLowerCase() !== 'scratch') {
        found.push({ line: instruction.line, image, where: 'FROM' });
      }
      if (words[1]?.toUpperCase() === 'AS' && words[2] !== undefined) {
        stages.add(words[2].toLowerCase());
      }
    } else if (name === 'COPY' || name === 'ADD') {
      for (const word of rest) {
        const from = /^--from=(.+)$/.exec(word)?.[1];
        if (from !== undefined && !isStage(from)) {
          found.push({ line: instruction.line, image: from, where: 'COPY --from' });
        }
      }
    } else if (name === 'RUN') {
      for (const word of rest) {
        if (!word.startsWith('--mount=')) continue;
        const from = /(?:^|,)from=([^,]+)/.exec(word.slice('--mount='.length))?.[1];
        if (from !== undefined && !isStage(from)) {
          found.push({ line: instruction.line, image: from, where: 'RUN --mount from' });
        }
      }
    }
  }
  return found.sort((a, b) => a.line - b.line);
}
