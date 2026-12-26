import { isRecord } from './settings';

/** One image an AI suggests for a pack: the answer, its description and where to find a picture */
export interface PackIdea {
  answer: string;
  description: string;
  /** Title of the English Wikipedia article about the answer; may be empty */
  wikipediaTitle: string;
  /** What the answer is, which decides where its picture is looked for first */
  kind: IdeaKind;
}

export const IDEA_KINDS = ['person', 'film', 'tv', 'other'] as const;
export type IdeaKind = (typeof IDEA_KINDS)[number];

/** A failure the host can read and act on */
export class AiError extends Error {}

export const IDEA_COUNTS = [5, 10, 15, 20, 25];
export const DEFAULT_IDEA_COUNT = 10;

const MODEL = 'claude-opus-5-6';

const SCHEMA = {
  type: 'object',
  properties: {
    images: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          description: { type: 'string' },
          wikipediaTitle: { type: 'string' },
          kind: { type: 'string', enum: IDEA_KINDS },
        },
        required: ['answer', 'description', 'wikipediaTitle', 'kind'],
        additionalProperties: false,
      },
    },
  },
  required: ['images'],
  additionalProperties: false,
} as const;

const SYSTEM = `You write picture rounds for a party guessing game. A square picture is hidden under tiles; teams uncover tiles and guess what it shows. The host reads the answer and a short description aloud at the reveal.

For the category you are given, list well-known answers that a mixed group of adults could plausibly guess, and that have one obvious, recognisable picture (a person, place, animal, object, film, and so on). Vary them across the category and mix easier with harder ones.

For each one give:
- answer: the name as the host would say it, a few words at most.
- description: one or two plain sentences with an interesting fact, under 200 characters. Do not repeat the answer as the whole sentence.
- wikipediaTitle: the exact title of the English Wikipedia article about it, used to find its picture. Leave it empty only if you are not sure one exists.
- kind: "person" for a real person, "film" for a film, "tv" for a TV show, and "other" for anything else, including fictional characters.

The host may add a note on what they want. Follow it when choosing answers, staying within the category.`;

/** The longest note the host can add about what they want */
export const MAX_INSTRUCTIONS = 500;

/** What Claude is asked: the category, how many, what to avoid and the host's own note. */
export function ideaRequest(
  category: string,
  count: number,
  existing: string[],
  instructions = '',
): string {
  const note = instructions.trim().slice(0, MAX_INSTRUCTIONS);
  const lines = [`Category: ${category}`, `Number of images: ${count}`];
  if (note !== '') lines.push(`What the host wants: ${note}`);
  if (existing.length > 0) {
    lines.push(`Already in the pack, do not repeat: ${existing.join('; ')}`);
  }
  return lines.join('\n');
}

/**
 * How an answer is compared with others: case, accents, punctuation and a leading
 * "the", "a" or "an" do not count, so "The Godfather" and "godfather" are the same.
 */
export function answerKey(answer: string): string {
  const plain = answer
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return plain.replace(/^(the|an|a)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Keeps the well-formed suggestions, drops ones already in the pack or repeated, and stops at the count. */
export function parseIdeas(value: unknown, count: number, existing: string[] = []): PackIdea[] {
  const list = isRecord(value) && Array.isArray(value.images) ? value.images : [];
  const seen = new Set(existing.map(answerKey));
  const ideas: PackIdea[] = [];
  for (const item of list) {
    if (ideas.length >= count) break;
    if (!isRecord(item) || typeof item.answer !== 'string') continue;
    const answer = item.answer.trim();
    const key = answerKey(answer);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    ideas.push({
      answer,
      description: typeof item.description === 'string' ? item.description.trim() : '',
      wikipediaTitle: typeof item.wikipediaTitle === 'string' ? item.wikipediaTitle.trim() : '',
      kind: IDEA_KINDS.find((kind) => kind === item.kind) ?? 'other',
    });
  }
  return ideas;
}

/**
 * Asks Claude for answers and descriptions in a category. The request goes straight
 * from this browser to Anthropic with the host's own key; there is no server in between.
 */
export async function generateIdeas(
  apiKey: string,
  category: string,
  count: number,
  existing: string[],
  instructions = '',
): Promise<PackIdea[]> {
  // Loaded on first use, so the rest of the app does not carry it.
  const [{ default: Anthropic }, { jsonSchemaOutputFormat }] = await Promise.all([
    import('@anthropic-ai/sdk'),
    import('@anthropic-ai/sdk/helpers/json-schema'),
  ]);
  // The key is the host's own and never leaves this browser except to Anthropic.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{ role: 'user', content: ideaRequest(category, count, existing, instructions) }],
    });
    if (response.stop_reason === 'refusal') {
      throw new AiError(
        'Claude declined to write a pack for this category. Try wording it differently.',
      );
    }
    if (response.stop_reason !== 'end_turn') {
      throw new AiError('Claude did not finish the list. Try again.');
    }
    const ideas = parseIdeas(response.parsed_output, count, existing);
    if (ideas.length === 0) throw new AiError('Claude returned nothing usable. Try again.');
    return ideas;
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError
    ) {
      throw new AiError('The API key was not accepted. Check it in Settings.');
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new AiError(
        'Anthropic is limiting requests for this key right now. Wait a minute and try again.',
      );
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new AiError('Anthropic could not be reached. Check the internet connection.');
    }
    if (error instanceof Anthropic.APIError) {
      throw new AiError(`Anthropic returned an error: ${error.message}`);
    }
    throw new AiError('Claude’s reply could not be read. Try again.');
  }
}
