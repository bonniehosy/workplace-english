const get = (id) => document.getElementById(id);
const search = get('search');
const quizTopic = get('quiz-topic');
const length = get('length');
const cards = get('cards');
const answer = get('answer');
const feedback = get('feedback');
const audioStatus = get('audio-status');
const speaker = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13-1a5 5 0 0 1 0 8m2.8-10a8 8 0 0 1 0 12"/></svg>';
const topics = [...new Set(vocabulary.map(([topic]) => topic))];
const audioTracks = new Map(vocabulary.map((entry, index) => [entry, pronunciationAudio[index]]));
let questions = [];
let responses = [];
let currentAudio;
let toastTimer;

function normalise(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[‐‑–—]/g, '-').trim().replace(/\s+/g, ' ');
}

function showAudioMessage(message) {
  clearTimeout(toastTimer);
  audioStatus.textContent = message;
  audioStatus.hidden = false;
  toastTimer = setTimeout(() => { audioStatus.hidden = true; }, 6500);
}

function stopAudio() {
  currentAudio?.pause();
  currentAudio = null;
  clearTimeout(toastTimer);
  audioStatus.hidden = true;
}

function speak(entry, rate = 1) {
  stopAudio();
  const audio = new Audio(audioTracks.get(entry));
  audio.playbackRate = rate;
  currentAudio = audio;
  audio.play().catch(() => {
    if (currentAudio === audio) {
      showAudioMessage('Audio could not play. Check your internet connection and tap Listen again.');
    }
  });
}

function matchesTopic(entry, topic) {
  return !topic || entry[0] === topic;
}

function renderCards() {
  const query = normalise(search.value);
  const matches = vocabulary.filter(([, term]) => normalise(term).includes(query));
  cards.replaceChildren();
  get('count').textContent = `${matches.length} of ${vocabulary.length} words and phrases`;
  get('no-results').hidden = matches.length !== 0;
  for (const entry of matches) {
    const [, term, sentence] = entry;
    const card = document.createElement('article');
    card.className = 'card';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word';
    button.setAttribute('aria-label', `Listen to ${term}`);
    const word = document.createElement('span');
    word.textContent = term;
    const icon = document.createElement('span');
    icon.className = 'speaker';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = speaker;
    button.append(word, icon);
    button.addEventListener('click', () => speak(entry));
    const example = document.createElement('p');
    const match = sentence.toLowerCase().indexOf(term.toLowerCase());
    const highlight = document.createElement('mark');
    highlight.textContent = sentence.slice(match, match + term.length);
    example.append(sentence.slice(0, match), highlight, sentence.slice(match + term.length));
    card.append(button, example);
    cards.append(card);
  }
}

function showPage() {
  stopAudio();
  const page = location.hash === '#dictation' ? 'dictation' : 'learn';
  for (const link of document.querySelectorAll('nav a')) {
    const active = link.dataset.page === page;
    get(link.dataset.page).hidden = !active;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function fillLengths() {
  const count = vocabulary.filter((entry) => matchesTopic(entry, quizTopic.value)).length;
  const previous = length.value;
  const sizes = [5, 10, 20].filter((size) => size < count);
  length.replaceChildren(...sizes.map((size) => new Option(`${size} questions`, size)), new Option(`All ${count} questions`, 'all'));
  length.value = [...length.options].some(({value}) => value === previous) ? previous : sizes.includes(10) ? '10' : length.options[0].value;
}

function shuffle(entries) {
  const order = [...entries];
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order;
}

function startRound(entries) {
  questions = entries;
  responses = [];
  get('setup').hidden = true;
  get('results').hidden = true;
  get('round').hidden = false;
  showQuestion();
}

function showQuestion() {
  stopAudio();
  get('question').textContent = `Question ${responses.length + 1} of ${questions.length}`;
  get('progress').max = questions.length;
  get('progress').value = responses.length;
  answer.value = '';
  answer.readOnly = false;
  get('check').hidden = false;
  get('skip').hidden = false;
  get('next').hidden = true;
  feedback.className = 'feedback';
  feedback.textContent = '';
  get('question').focus();
}

function currentQuestion() {
  return questions[responses.length - (answer.readOnly ? 1 : 0)];
}

function grade(skipped = false) {
  if (answer.readOnly) return;
  const entry = currentQuestion();
  const [, term,,, alternatives = []] = entry;
  const typed = answer.value.trim();
  if (!typed && !skipped) {
    feedback.className = 'feedback';
    feedback.textContent = 'Type the word or phrase, or choose Skip.';
    answer.focus();
    return;
  }
  const correct = !skipped && [term, ...alternatives].some((spelling) => normalise(typed) === normalise(spelling));
  responses.push({entry, correct, typed: skipped ? '' : typed});
  answer.readOnly = true;
  feedback.className = `feedback ${correct ? 'good' : skipped ? 'skipped' : 'missed'}`;
  const emoji = document.createElement('span');
  emoji.setAttribute('aria-hidden', 'true');
  emoji.textContent = correct ? '🎉' : skipped ? '⏭️' : '❌';
  const heading = document.createElement('span');
  heading.className = 'feedback-heading';
  heading.append(emoji, correct ? ' Correct!' : skipped ? ' Skipped' : ' Incorrect');
  const spelling = document.createElement('span');
  spelling.className = 'feedback-spelling';
  spelling.textContent = term;
  feedback.replaceChildren(heading, spelling);
  get('progress').value = responses.length;
  get('check').hidden = true;
  get('skip').hidden = true;
  get('next').hidden = false;
  get('next').textContent = responses.length === questions.length ? 'See results' : 'Next question';
  get('next').focus();
}

function showResults() {
  stopAudio();
  const score = responses.filter(({correct}) => correct).length;
  const missed = responses.filter(({correct}) => !correct);
  get('round').hidden = true;
  get('results').hidden = false;
  get('result-title').textContent = responses.length ? `${score} of ${responses.length} correct` : 'Round ended';
  get('result-note').textContent = missed.length ? 'Review these words before trying them again.' :
    responses.length ? 'You spelled every answer you checked correctly.' : 'Start a new round whenever you are ready.';
  get('retry').hidden = missed.length === 0;
  get('review').replaceChildren(...missed.map(({entry, typed}) => {
    const item = document.createElement('li');
    const word = document.createElement('strong');
    word.textContent = entry[1];
    item.append(word, typed ? ` · You typed: ${typed}` : ' · Skipped');
    return item;
  }));
  get('result-title').focus();
}

quizTopic.append(new Option('All topics', ''), ...topics.map((topic) => new Option(topic, topic)));

search.addEventListener('input', renderCards);
quizTopic.addEventListener('change', fillLengths);
get('setup').addEventListener('submit', (event) => {
  event.preventDefault();
  const entries = shuffle(vocabulary.filter((entry) => matchesTopic(entry, quizTopic.value)));
  startRound(length.value === 'all' ? entries : entries.slice(0, Number(length.value)));
});
get('listen').addEventListener('click', () => speak(currentQuestion()));
get('slow').addEventListener('click', () => speak(currentQuestion(), .8));
get('answer-form').addEventListener('submit', (event) => {
  event.preventDefault();
  grade();
});
get('skip').addEventListener('click', () => grade(true));
get('next').addEventListener('click', () => {
  if (responses.length === questions.length) showResults();
  else showQuestion();
});
get('quit').addEventListener('click', showResults);
get('retry').addEventListener('click', () => startRound(shuffle(responses.filter(({correct}) => !correct).map(({entry}) => entry))));
get('new-round').addEventListener('click', () => {
  get('results').hidden = true;
  get('setup').hidden = false;
  quizTopic.focus();
});
window.addEventListener('hashchange', showPage);
renderCards();
fillLengths();
showPage();
