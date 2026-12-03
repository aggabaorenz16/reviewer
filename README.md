# ReviewMate

A static website (HTML + CSS + JavaScript, no server code) with practice quizzes for the BJMP, NAPOLCOM and Civil Service exams.

## Files

| File | What it is |
|---|---|
| `index.html` | Home page |
| `quiz.html` | Quiz setup and quiz engine (settings come from the URL, e.g. `quiz.html?cat=bjmp&mode=exam&timer=1`) |
| `reviewer.html`, `requirements.html`, `neuro.html`, `cse.html`, `napolcom.html`, `scores.html` | Other pages |
| `data/questions.js` | **The question bank: edit this to add questions** |
| `assets/app.js` | Mock exam presets, subject cards, counts |
| `assets/quiz.js` | Quiz logic |
| `assets/style.css` | Styles |

## Adding questions

Open `data/questions.js` and copy a line inside any subject:

```js
{ q: "Your question?", c: ["Correct answer", "Wrong 1", "Wrong 2", "Wrong 3"], a: 0, e: "Explanation." },
```

Put the correct answer first and keep `a: 0`. Choices are shuffled automatically.

## Deploy to Vercel

**Option A: Vercel CLI**

```bash
cd C:\xampp\htdocs\BJMP
npx vercel          # log in, accept the defaults (no build command, output = root)
npx vercel --prod   # publish to production
```

**Option B: GitHub**

1. Push this folder to a GitHub repository.
2. On vercel.com, choose **Add New → Project** and import the repository.
3. Framework preset: **Other**. Leave the build command empty and the output directory as the root.
4. Click **Deploy**.
