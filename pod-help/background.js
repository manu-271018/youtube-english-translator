/**
 * pod-help Background Service Worker
 * Evaluates word difficulty in real time and returns instant meanings & plain-English explanations.
 */

const explanationCache = new Map();

const SENSITIVITY_THRESHOLDS = {
  strict: 7,    // Only rare & very advanced words
  balanced: 18, // Hard, academic & nuanced words
  broad: 35     // All notable / uncommon words
};

// 0ms instant fast-path for frequent podcast hard words (avoids network latency)
const INSTANT_HARD_WORDS = {
  ubiquitous: ["adjective", "Present, appearing, or found everywhere at the same time.", "In other words: everywhere, omnipresent, pervasive."],
  nuance: ["noun", "A subtle difference in or shade of meaning, expression, or sound.", "A small but important distinction that changes the meaning."],
  paradigm: ["noun", "A typical example, pattern, or underlying framework of something.", "The fundamental way people think about or model a topic."],
  dichotomy: ["noun", "A division or contrast between two things that are represented as completely opposed.", "Splitting something into two strict, opposite halves."],
  heuristic: ["noun", "A practical mental shortcut or rule of thumb used to solve problems quickly.", "Not guaranteed to be perfect, but good enough for fast decisions."],
  pragmatic: ["adjective", "Dealing with things sensibly and realistically based on practical results.", "Focused on what actually works rather than pure theory."],
  mitigate: ["verb", "To make something less severe, harmful, or painful.", "In other words: lessen, ease, cushion, reduce impact."],
  exacerbate: ["verb", "To make a problem, bad situation, or negative feeling worse.", "In other words: worsen, intensify, aggravate."],
  extrapolate: ["verb", "To extend or project known data or trends into an unknown future situation.", "Predicting what will happen next based on current patterns."],
  proliferate: ["verb", "To increase rapidly in numbers or multiply.", "Spreading or growing very fast."],
  obfuscate: ["verb", "To make something unclear, confusing, or hard to understand.", "In other words: obscure, cloud, muddy the waters."],
  juxtapose: ["verb", "To place two things close together for contrasting effect.", "Putting two ideas side-by-side to highlight their differences."],
  tacit: ["adjective", "Understood or implied without being directly stated.", "An unspoken agreement or assumption."],
  dogma: ["noun", "A principle or set of beliefs laid down as incontrovertibly true.", "Rigid beliefs accepted without questioning."],
  hubris: ["noun", "Excessive pride, arrogance, or dangerous overconfidence.", "Overestimating yourself in a way that often leads to a downfall."],
  empirical: ["adjective", "Based on observation, experiment, or real-world evidence rather than theory.", "Proven by data and experience, not just guesswork."],
  arbitrary: ["adjective", "Based on random choice or personal whim rather than a reason or system.", "Chosen without a clear rule or logic."],
  ambiguous: ["adjective", "Open to more than one interpretation; not having one clear meaning.", "Unclear or vague because it could mean different things."],
  anomaly: ["noun", "Something that deviates from what is standard, normal, or expected.", "An outlier or strange exception to the rule."],
  apathy: ["noun", "Lack of interest, enthusiasm, or concern.", "Simply not caring about what happens."],
  candid: ["adjective", "Truthful, straightforward, and frank.", "Speaking openly without sugarcoating."],
  consensus: ["noun", "General agreement among a group of people.", "When most people agree on the same conclusion."],
  cynical: ["adjective", "Believing that people are motivated purely by self-interest; distrustful.", "Assuming the worst motives behind people's actions."],
  dearth: ["noun", "A scarcity or lack of something.", "In other words: shortage, scarcity, insufficiency."],
  discern: ["verb", "To recognize, perceive, or distinguish something clearly.", "Spotting the difference or hidden truth."],
  disparity: ["noun", "A great difference or inequality between two things.", "An unfair or wide gap between two groups or numbers."],
  dubious: ["adjective", "Hesitating or doubting; not to be relied upon.", "Sketchy, questionable, or hard to believe."],
  eclectic: ["adjective", "Deriving ideas, style, or taste from a broad and diverse range of sources.", "A mix-and-match blend from many different places."],
  efficacy: ["noun", "The ability to produce a desired or intended result.", "How well something actually works in practice."],
  eloquent: ["adjective", "Fluent, persuasive, and clearly expressive in speaking or writing.", "Speaking in a smooth, compelling, and vivid way."],
  elusive: ["adjective", "Difficult to find, catch, or achieve.", "Hard to pin down or capture."],
  enigma: ["noun", "A person or thing that is mysterious, puzzling, or difficult to understand.", "A riddle or mystery."],
  ephemeral: ["adjective", "Lasting for a very short time.", "Temporary and quick to fade away."],
  equivocal: ["adjective", "Open to more than one interpretation; deliberately ambiguous.", "Giving a vague answer to avoid committing."],
  esoteric: ["adjective", "Intended for or likely to be understood by only a small group with specialized knowledge.", "Niche, insider-only, or obscure."],
  ethos: ["noun", "The characteristic spirit, values, or moral character of a culture, era, or community.", "The core guiding values behind a group or person."],
  fallacy: ["noun", "A mistaken belief, especially one based on unsound reasoning.", "A logical flaw or false argument."],
  feasible: ["adjective", "Possible to do easily or conveniently.", "Realistic and doable."],
  futile: ["adjective", "Incapable of producing any useful result; pointless.", "A waste of effort that won't change the outcome."],
  hypothetical: ["adjective", "Based on or serving as a hypothesis; imagined for the sake of argument.", "A 'what-if' scenario rather than a proven fact."],
  implicit: ["adjective", "Implied though not plainly expressed.", "Built-in or understood without saying it out loud."],
  inherent: ["adjective", "Existing in something as a permanent, essential, or characteristic attribute.", "Built-in from the start; part of its nature."],
  innocuous: ["adjective", "Not harmful or offensive.", "Harmless and safe."],
  insidious: ["adjective", "Proceeding in a gradual, subtle way, but with harmful effects.", "Sneaky and damaging over time."],
  intrinsic: ["adjective", "Belonging naturally; essential.", "Part of the core value or nature of something."],
  jargon: ["noun", "Special words or expressions used by a profession or group that are hard for others to understand.", "Insider buzzwords or technical slang."],
  latent: ["adjective", "Existing but not yet developed, visible, or active.", "Hidden potential waiting to come out."],
  lucid: ["adjective", "Expressed clearly; easy to understand.", "Crystal clear and sharp."],
  malleable: ["adjective", "Easily influenced, shaped, or trained.", "Flexible and adaptable."],
  meticulous: ["adjective", "Showing great attention to detail; very careful and precise.", "Ultra-thorough and perfectionist."],
  mundane: ["adjective", "Lacking interest or excitement; dull and everyday.", "Ordinary, routine, or boring."],
  myriad: ["noun", "A countless or extremely great number.", "Tons of; an overwhelming variety."],
  nebulous: ["adjective", "In the form of a cloud or haze; vague and ill-defined.", "Fuzzy, unclear, or lacking sharp boundaries."],
  niche: ["noun", "A specialized segment of the market or a comfortable, specific role.", "A small, focused corner or specialty."],
  obsolete: ["adjective", "No longer produced or used; out of date.", "Replaced by something newer."],
  oblivious: ["adjective", "Not aware of or not concerned about what is happening around one.", "Completely unaware or tuned out."],
  opaque: ["adjective", "Not able to be seen through; hard to understand or non-transparent.", "Secretive, unclear, or hard to see inside."],
  orthodox: ["adjective", "Following traditional or generally accepted rules or beliefs.", "Conventional, mainstream, by-the-book."],
  ostensible: ["adjective", "Stated or appearing to be true, but not necessarily so.", "What something looks like on the surface."],
  paradox: ["noun", "A seemingly absurd or self-contradictory statement that may nonetheless be true.", "Something that sounds impossible or opposite, yet makes sense."],
  paramount: ["adjective", "More important than anything else; supreme.", "Top priority above all else."],
  partisan: ["adjective", "Prejudiced in favor of a particular cause or political party.", "One-sided or biased toward a camp."],
  paucity: ["noun", "The presence of something in only small or insufficient quantities.", "A shortage or lack of something."],
  pedantic: ["adjective", "Excessively concerned with minor details, rules, or showing off knowledge.", "Nitpicky about tiny technicalities."],
  perennial: ["adjective", "Lasting or existing for a long or apparently infinite time; enduring.", "Coming back year after year; timeless."],
  pernicious: ["adjective", "Having a harmful effect, especially in a gradual or subtle way.", "Deeply destructive over time."],
  pertinent: ["adjective", "Relevant or applicable to a particular matter.", "Directly on-topic and useful."],
  plausible: ["adjective", "Seeming reasonable or probable.", "Believable enough to be true."],
  plethora: ["noun", "A large or excessive amount of something.", "Way too much; an abundance."],
  poignant: ["adjective", "Evoking a keen sense of sadness, regret, or deep emotion.", "Emotionally moving and memorable."],
  precedent: ["noun", "An earlier event or action regarded as an example or guide for future ones.", "A past case that sets the standard for what comes next."],
  preclude: ["verb", "To prevent from happening; make impossible.", "Rule out in advance."],
  prevalent: ["adjective", "Widespread in a particular area or at a particular time.", "Very common right now."],
  profound: ["adjective", "Very great or intense; having deep insight or meaning.", "Deep, weighty, and thought-provoking."],
  prolific: ["adjective", "Producing much fruit, foliage, or many works/ideas.", "Highly productive and creative."],
  propensity: ["noun", "An inclination or natural tendency to behave in a particular way.", "A built-in habit or leaning toward something."],
  proxy: ["noun", "A figure, agent, or measure that represents or stands in for another.", "A stand-in or indirect measurement."],
  prudent: ["adjective", "Acting with or showing care and thought for the future.", "Wise, cautious, and forward-thinking."],
  pundit: ["noun", "An expert in a particular subject who frequently gives opinions in public.", "A media commentator or analyst."],
  rationale: ["noun", "A set of reasons or a logical basis for a course of action or belief.", "The underlying 'why' behind a decision."],
  reciprocal: ["adjective", "Given, felt, or done in return; mutual.", "Two-way or mutually exchanged."],
  redundant: ["adjective", "Not or no longer needed or useful; repetitive.", "Unnecessary duplication or extra backup."],
  refute: ["verb", "To prove a statement or theory to be wrong or false.", "Disprove with evidence."],
  resilient: ["adjective", "Able to withstand or recover quickly from difficult conditions.", "Tough and able to bounce back."],
  rhetoric: ["noun", "The art of effective or persuasive speaking or writing, sometimes lacking sincerity.", "Persuasive language or political spin."],
  rigorous: ["adjective", "Extremely thorough, exhaustive, or accurate.", "Strict, disciplined, and demanding."],
  salient: ["adjective", "Most noticeable or important.", "The key point that stands out."],
  scrutiny: ["noun", "Critical observation or examination.", "Close, careful inspection."],
  semantics: ["noun", "The branch of linguistics concerned with meaning; arguing over word choices.", "The exact meaning of words, often used when debating phrasing."],
  sporadic: ["adjective", "Occurring at irregular intervals or only in a few places.", "Scattered and occasional."],
  stigma: ["noun", "A mark of disgrace associated with a particular circumstance, quality, or person.", "Social shame or unfair negative label."],
  stoic: ["adjective", "Enduring pain and hardship without showing feelings or complaining.", "Calm and unshaken under pressure."],
  stringent: ["adjective", "Strict, precise, and exacting.", "Very strict rules or standards."],
  superfluous: ["adjective", "Unnecessary, especially through being more than enough.", "Extra and unneeded."],
  synthesis: ["noun", "The combination of ideas to form a theory or system.", "Blending multiple pieces into one unified whole."],
  tangible: ["adjective", "Perceptible by touch; clear and definite; real.", "Concrete and measurable, not just abstract."],
  tentative: ["adjective", "Not certain or fixed; provisional.", "Uncertain, cautious, or subject to change."],
  turbulent: ["adjective", "Characterized by conflict, disorder, or confusion; not stable.", "Chaotic, rocky, or unstable."],
  unprecedented: ["adjective", "Never done or known before.", "Completely new with no past example."],
  vehement: ["adjective", "Showing strong feeling; forceful, passionate, or intense.", "Fierce and emphatic."],
  viable: ["adjective", "Capable of working successfully; feasible.", "Workable and able to survive."],
  vindicate: ["verb", "To clear someone of blame or suspicion; show to be right.", "Prove right after being doubted."],
  volatile: ["adjective", "Liable to change rapidly and unpredictably, especially for the worse.", "Unstable and quick to swing."],
  zeal: ["noun", "Great energy or enthusiasm in pursuit of a cause or an objective.", "Intense passion and drive."]
};

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install" || details.reason === "update") {
    chrome.storage.local.set({
      isListening: true,
      isPanelVisible: true,
      listenMode: "auto",
      sensitivity: "balanced",
      sessionWords: []
    });
  }
});

function getLemmaCandidates(raw) {
  const w = raw.toLowerCase().trim();
  const candidates = [w];

  const push = (val) => {
    if (val && val.length >= 3 && !candidates.includes(val)) {
      candidates.push(val);
    }
  };

  if (w.endsWith("ies") && w.length > 4) push(w.slice(0, -3) + "y");
  if (w.endsWith("ied") && w.length > 4) push(w.slice(0, -3) + "y");
  if (w.endsWith("ves") && w.length > 4) {
    push(w.slice(0, -3) + "f");
    push(w.slice(0, -3) + "fe");
  }
  if (w.endsWith("es") && w.length > 4) push(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) push(w.slice(0, -1));

  if (w.endsWith("ing") && w.length > 5) {
    const stem = w.slice(0, -3);
    push(stem);
    push(stem + "e");
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
  }

  if (w.endsWith("ed") && w.length > 4) {
    const stem = w.slice(0, -2);
    push(stem);
    push(stem + "e");
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
  }

  if (w.endsWith("ly") && w.length > 4) {
    const stem = w.slice(0, -2);
    push(stem);
    if (stem.endsWith("i")) push(stem.slice(0, -1) + "y");
  }

  if (w.endsWith("ness") && w.length > 6) push(w.slice(0, -4));
  if (w.endsWith("ment") && w.length > 6) push(w.slice(0, -4));
  if (w.endsWith("ity") && w.length > 5) {
    push(w.slice(0, -3));
    push(w.slice(0, -3) + "e");
  }

  return candidates;
}

function expandPos(shortPos) {
  const map = { n: "noun", v: "verb", adj: "adjective", adv: "adverb", u: "term" };
  return map[shortPos] || shortPos || "term";
}

async function fetchDatamuseInfo(word) {
  try {
    const res = await fetch(
      `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=dpf&max=5`
    );
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) return null;

    const exact = list.find((item) => item.word?.toLowerCase() === word) || list[0];
    let freq = null;
    for (const tag of exact.tags || []) {
      if (tag.startsWith("f:")) {
        const parsed = parseFloat(tag.slice(2));
        if (Number.isFinite(parsed)) freq = parsed;
      }
    }

    const defs = (exact.defs || []).map((d) => {
      const tabIdx = d.indexOf("\t");
      if (tabIdx === -1) return { pos: "", def: d };
      return {
        pos: expandPos(d.slice(0, tabIdx)),
        def: d.slice(tabIdx + 1).trim()
      };
    });

    return { word: exact.word, freq, defs };
  } catch (_) {
    return null;
  }
}

async function fetchDictionaryApi(candidates) {
  for (const candidate of candidates) {
    try {
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(candidate)}`
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data) || !data[0]?.meanings?.length) continue;

      const entry = data[0];
      const phonetic =
        entry.phonetic || (entry.phonetics || []).find((p) => p.text)?.text || "";
      const firstMeaning = entry.meanings[0];
      const defs = firstMeaning.definitions || [];
      const primaryDef = defs[0]?.definition || "";
      if (!primaryDef) continue;

      const secondaryDef =
        defs[1]?.definition || entry.meanings[1]?.definitions?.[0]?.definition || "";
      const example =
        defs.find((d) => d.example)?.example ||
        entry.meanings[1]?.definitions?.find((d) => d.example)?.example ||
        "";

      const synSet = new Set();
      for (const m of entry.meanings) {
        for (const s of m.synonyms || []) synSet.add(s);
        for (const d of m.definitions || []) {
          for (const s of d.synonyms || []) synSet.add(s);
        }
      }

      return {
        baseWord: entry.word || candidate,
        phonetic,
        partOfSpeech: firstMeaning.partOfSpeech || "term",
        primaryDef,
        secondaryDef,
        example,
        synonyms: Array.from(synSet).slice(0, 4)
      };
    } catch (_) {}
  }
  return null;
}

async function fetchWikipediaSummary(word) {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.type === "disambiguation" || !data.extract) return null;
    const sentences = data.extract.match(/[^.!?]+[.!?]+/g) || [data.extract];
    return sentences.slice(0, 2).join(" ").trim();
  } catch (_) {
    return null;
  }
}

function getDifficultyLabel(freq) {
  if (freq === null || freq === undefined) return "Hard Word";
  if (freq < 2) return "Rare";
  if (freq < 10) return "Advanced";
  if (freq < 20) return "Academic";
  return "Notable";
}

function buildExplanation({ dict, datamuse, wiki }) {
  const parts = [];
  if (dict?.secondaryDef && dict.secondaryDef !== dict.primaryDef) {
    parts.push(dict.secondaryDef);
  } else if (datamuse?.defs?.length > 1 && datamuse.defs[1].def !== dict?.primaryDef) {
    parts.push(datamuse.defs[1].def);
  }
  if (dict?.synonyms?.length) {
    parts.push(`In other words: ${dict.synonyms.join(", ")}.`);
  }
  if (wiki && (!dict || parts.length === 0)) {
    parts.push(wiki);
  }
  return parts.join(" ");
}

async function explainWord(rawWord, sensitivity = "balanced") {
  const word = (rawWord || "").trim().toLowerCase();
  if (!word || word.length < 4) return { found: false };

  const cacheKey = `${word}:${sensitivity}`;
  if (explanationCache.has(cacheKey)) {
    return explanationCache.get(cacheKey);
  }

  const candidates = getLemmaCandidates(word);

  // 0ms instant fast-path check for known hard words & their inflections
  for (const cand of candidates) {
    if (INSTANT_HARD_WORDS[cand]) {
      const [pos, meaning, explanation] = INSTANT_HARD_WORDS[cand];
      const displayTerm = cand !== word ? `${word} (${cand})` : word;
      const result = {
        found: true,
        entry: {
          term: displayTerm,
          rawWord: word,
          phonetic: "",
          partOfSpeech: pos,
          level: "Hard Word",
          meaning,
          explanation,
          example: ""
        }
      };
      explanationCache.set(cacheKey, result);
      return result;
    }
  }

  const threshold = SENSITIVITY_THRESHOLDS[sensitivity] ?? SENSITIVITY_THRESHOLDS.balanced;

  const [datamuse, dict] = await Promise.all([
    fetchDatamuseInfo(word),
    fetchDictionaryApi(candidates)
  ]);

  if (datamuse && datamuse.freq !== null) {
    if (datamuse.freq >= threshold || (word.length <= 5 && datamuse.freq >= 10)) {
      const skipped = { found: false, skippedCommon: true };
      explanationCache.set(cacheKey, skipped);
      return skipped;
    }
  }

  let wiki = null;
  if (!dict && (!datamuse || !datamuse.defs?.length)) {
    wiki = await fetchWikipediaSummary(candidates[0]);
  }

  const primaryMeaning = dict?.primaryDef || datamuse?.defs?.[0]?.def || wiki || "";
  if (!primaryMeaning) {
    const notFound = { found: false };
    explanationCache.set(cacheKey, notFound);
    return notFound;
  }

  const explanation = buildExplanation({ dict, datamuse, wiki });
  const baseWord = dict?.baseWord || datamuse?.word || word;
  const displayTerm = baseWord.toLowerCase() !== word ? `${word} (${baseWord})` : word;

  const result = {
    found: true,
    entry: {
      term: displayTerm,
      rawWord: word,
      phonetic: dict?.phonetic || "",
      partOfSpeech: dict?.partOfSpeech || datamuse?.defs?.[0]?.pos || "concept",
      level: getDifficultyLabel(datamuse?.freq),
      meaning: primaryMeaning,
      explanation,
      example: dict?.example || ""
    }
  };

  explanationCache.set(cacheKey, result);
  return result;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "EXPLAIN_WORD") return false;

  explainWord(msg.word, msg.sensitivity)
    .then((result) => sendResponse(result))
    .catch(() => sendResponse({ found: false }));

  return true;
});
