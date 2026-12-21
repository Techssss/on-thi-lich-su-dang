const byId = id => document.getElementById(id);
const chapterNames = ["Nhập môn", "Chương 1", "Chương 2", "Chương 3"];

function card(id, chapter, kind, prompt, choices, explanation, pages) {
  return {id, chapter, kind, prompt, choices, explanation, pages: [...new Set(pages)]};
}

const questions = extraQuestions.map(([chapter, page, prompt, correct, otherA, otherB, explanation], index) =>
  card("concept-" + index, chapter, "concept", prompt, [correct, otherA, otherB], explanation, [page])
);

quizzes.forEach((group, chapter) => group.forEach(([prompt, correct, otherA, otherB, explanation], index) => {
  const page = Number.parseInt(chapters[chapter].topics[index][1], 10);
  questions.push(card(`core-${chapter}-${index}`, chapter, "concept", prompt, [correct, otherA, otherB], explanation, [page]));
}));

function yearOf(date) {
  const years = date.match(/\d{4}/g);
  return years ? Number(years[years.length - 1]) : 0;
}

function dateType(date) {
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(date)) return "day";
  if (/^\d{1,2}\/\d{4}$/.test(date)) return "month";
  if (/^\d{4}$/.test(date)) return "year";
  return "range";
}

milestones.forEach((entries, chapter) => entries.forEach(([date, event, page], index) => {
  const others = entries.filter(([otherDate]) => otherDate !== date);
  const nearby = [...others].sort((a, b) => Math.abs(yearOf(a[0]) - yearOf(date)) - Math.abs(yearOf(b[0]) - yearOf(date)));
  const comparable = nearby.filter(([otherDate]) => dateType(otherDate) === dateType(date));
  const dates = [...new Set([...comparable, ...nearby].map(([otherDate]) => otherDate))].slice(0, 2);
  const similarEvents = nearby.filter(([, otherEvent]) => otherEvent !== event && otherEvent.length <= Math.max(event.length + 35, 90));
  const events = [...new Set([...similarEvents, ...nearby].map(([, otherEvent]) => otherEvent).filter(otherEvent => otherEvent !== event))].slice(0, 2);
  const reason = `${date} · ${event}`;
  cardAndPush("when", `Mốc nào gắn với sự kiện sau? ${event}`, [date, ...dates]);
  cardAndPush("what", `${chapterNames[chapter]} · Sự kiện nào được ghi ở mốc ${date}?`, [event, ...events]);

  function cardAndPush(direction, prompt, choices) {
    questions.push(card(`date-${direction}-${chapter}-${index}`, chapter, "date", prompt, choices, reason, [page]));
  }
}));

sequenceQuestions.forEach(([chapter, events], index) => {
  const names = events.map(([name]) => name);
  const labels = ["I", "II", "III"];
  const offsets = [index % 3, (index + 2) % 3, (index + 1) % 3];
  const shown = offsets.map((offset, i) => `${labels[i]}. ${names[offset]}`);
  const [first, second, third] = [0, 1, 2].map(offset => labels[offsets.indexOf(offset)]);
  const explanation = events.map(([name, date]) => `${date} · ${name}`).join(" → ");
  questions.push(card("order-" + index, chapter, "order",
    "Xếp từ sớm đến muộn.\n" + shown.join("\n"),
    [`${first} → ${second} → ${third}`, `${second} → ${first} → ${third}`, `${first} → ${third} → ${second}`],
    explanation, events.map(([, , page]) => page)
  ));
});

const pastQuestions = pastExam.map(([number, chapter, pages, prompt, choices, correct, explanation, source]) => ({
  ...card("past-" + number, chapter, "past", prompt, choices, explanation, pages),
  number, correctChoice: choices[correct], source,
}));
const bank = new Map([...questions, ...pastQuestions].map(question => [question.id, question]));
let missed;
try {
  missed = new Set(JSON.parse(localStorage.getItem("lsd-luyen-de-sai-v1") || "[]").filter(id => bank.has(id)));
} catch {
  missed = new Set();
}

const setup = byId("setup");
const run = byId("run");
const result = byId("result");
const options = byId("options");
const feedback = byId("feedback");
const next = byId("next");
const chapterFilter = byId("chapter");
const typeFilter = byId("kind");
const lengthFilter = byId("length");
let round = [];
let index = 0;
let answered = 0;
let score = 0;
let wrong = [];
let locked = false;

function shuffle(values) {
  const order = [...values];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function pool() {
  return questions.filter(item =>
    (chapterFilter.value === "all" || Number(chapterFilter.value) === item.chapter) &&
    (typeFilter.value === "all" || typeFilter.value === item.kind)
  );
}

function updateSetup() {
  const available = pool().length;
  byId("setup-note").textContent = available ? `${available} câu phù hợp với bộ lọc.` : "Bộ lọc này chưa có câu. Chọn dạng câu hoặc chương khác.";
  byId("start").disabled = !available;
  byId("retry-saved").disabled = missed.size === 0;
  byId("retry-saved").textContent = missed.size ? `Ôn câu từng sai (${missed.size})` : "Chưa có câu sai để ôn";
}

function showSetup() {
  setup.hidden = false;
  run.hidden = true;
  result.hidden = true;
  updateSetup();
  byId("setup-title").focus();
}

function start(items) {
  if (!items.length) return;
  round = items;
  index = 0;
  answered = 0;
  score = 0;
  wrong = [];
  setup.hidden = true;
  run.hidden = false;
  result.hidden = true;
  byId("progress").max = round.length;
  showQuestion();
}

function showQuestion() {
  const item = round[index];
  locked = false;
  const label = item.kind === "past" ? "Đề năm ngoái · Câu gốc " + item.number : chapterNames[item.chapter];
  byId("position").textContent = `${label} · ${index + 1}/${round.length}`;
  byId("score").textContent = `Đúng ${score}/${answered}`;
  byId("progress").value = answered;
  const [prompt, ...lines] = item.prompt.split("\n");
  const question = byId("question");
  question.textContent = prompt;
  for (const line of lines) question.append(document.createElement("br"), document.createTextNode(line));
  options.replaceChildren();
  feedback.hidden = true;
  next.hidden = true;
  const displayed = item.kind === "past" ? item.choices : shuffle(item.choices);
  for (const [choiceIndex, choice] of displayed.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option";
    const letter = document.createElement("b");
    letter.textContent = String.fromCharCode(65 + choiceIndex);
    const label = document.createElement("span");
    label.textContent = choice;
    button.append(letter, label);
    button.addEventListener("click", () => answer(item, choice, button));
    options.append(button);
  }
  question.focus();
}

function answer(item, choice, selected) {
  if (locked) return;
  locked = true;
  answered++;
  const correctChoice = item.correctChoice ?? item.choices[0];
  const correct = choice === correctChoice;
  if (correct) {
    score++;
    missed.delete(item.id);
  } else {
    wrong.push(item);
    missed.add(item.id);
  }
  try { localStorage.setItem("lsd-luyen-de-sai-v1", JSON.stringify([...missed])); } catch { /* Lượt hiện tại vẫn hoạt động offline. */ }
  for (const option of options.children) {
    option.disabled = true;
    if (option.lastElementChild.textContent === correctChoice) option.classList.add("correct");
  }
  if (!correct) selected.classList.add("wrong");
  const explanation = byId("explanation");
  const verdict = document.createElement("strong");
  verdict.textContent = correct ? "Đúng rồi." : "Chưa đúng. Đáp án đúng là " + correctChoice;
  const reason = document.createElement("p");
  reason.textContent = item.explanation;
  explanation.replaceChildren(verdict, reason);
  const references = byId("references");
  references.replaceChildren();
  for (const page of item.pages) {
    const link = document.createElement("a");
    link.href = `on-thi-lich-su-dang.html#slide=${item.chapter},${page}`;
    link.textContent = "Xem slide " + page;
    link.target = "_blank";
    link.rel = "noopener";
    references.append(link);
  }
  if (item.source) {
    const link = document.createElement("a");
    [link.textContent, link.href] = item.source;
    link.target = "_blank";
    link.rel = "noopener";
    references.append(link);
  }
  feedback.hidden = false;
  next.hidden = false;
  next.textContent = index + 1 === round.length ? "Xem kết quả" : "Câu tiếp theo";
  byId("score").textContent = `Đúng ${score}/${answered}`;
  byId("progress").value = answered;
  next.focus({preventScroll:true});
}

function showResult() {
  run.hidden = true;
  result.hidden = false;
  byId("result-title").textContent = `Đúng ${score}/${answered} câu đã làm`;
  const remaining = round.length - answered;
  byId("result-summary").textContent = `${wrong.length} câu sai.${remaining ? " " + remaining + " câu chưa làm." : " Đã hoàn thành lượt luyện."}`;
  byId("retry-result").hidden = !wrong.length;
  byId("result-title").focus();
}

byId("total").textContent = questions.length;
byId("past-total").textContent = pastQuestions.length;
byId("start-past").textContent = `Làm ${pastQuestions.length} câu đề năm ngoái`;
byId("start-past").addEventListener("click", () => start(pastQuestions));
byId("settings").addEventListener("submit", event => {
  event.preventDefault();
  const choices = shuffle(pool());
  start(lengthFilter.value === "all" ? choices : choices.slice(0, Number(lengthFilter.value)));
});
chapterFilter.addEventListener("change", updateSetup);
typeFilter.addEventListener("change", updateSetup);
byId("retry-saved").addEventListener("click", () => start(shuffle([...missed].map(id => bank.get(id)))));
byId("retry-result").addEventListener("click", () => start(shuffle(wrong)));
byId("new-round").addEventListener("click", showSetup);
byId("end").addEventListener("click", showResult);
next.addEventListener("click", () => {
  if (index + 1 === round.length) showResult();
  else {
    index++;
    showQuestion();
  }
});
updateSetup();
