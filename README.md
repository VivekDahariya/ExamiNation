# ExamiNation

**Turn a question paper PDF into a real computer-based test.**

**Try it: https://examination-cbt.vercel.app**

Upload a JEE Main, JEE Advanced or NEET question paper, and ExamiNation gives you the same paper as a test on screen, with a timer, sections, a question palette and an answer sheet at the end. Three real papers, one of each exam, are ready on the home page, so you can try it without a PDF.

It is free. There is no login, and the PDF never leaves your device.

## What it does

1. **You upload the PDF.** The website works out the paper's name, exam, subjects, sections, question numbers and answer types by itself. The only thing you can change is the time.
2. **You take the test.** It works like the real computer-based test: instructions, timer, sections, question palette, mark for review, on-screen number pad and full screen.
3. **You get your answer sheet.** After you submit, every answer you chose is shown on an OMR-style sheet, which you can save as a PDF.

A few details that matter:

- **Questions are real text**, with properly written formulas. Diagrams stay as the original pictures.
- **A question is never half and half.** If it can't be written out correctly, the whole question is shown exactly as it is printed in the PDF.
- **Scanned and photographed papers** also work. Their questions are shown as pictures.
- **Nothing is lost on a refresh.** Your answers and the clock carry on, even if you close the tab.

## Tech stack

| Part | Used for |
|---|---|
| React and React Router | The website and its pages |
| Vite | Running and building the project |
| PDF.js | Opening the PDF and reading its letters, lines and pictures |
| Tesseract.js | Reading the letters on scanned or photographed pages |
| KaTeX | Showing formulas |
| IndexedDB and localStorage | Keeping your papers and answers in your own browser |

There is no server, no database and no AI service. The part that reads the paper is written for this project and is in `src/compiler`.

## Limitations

- **No marks or score yet.** The website ignores the answer key in the PDF, so you compare your answer sheet with the key yourself.
- **It can make mistakes.** Every institute prints its papers differently. A new layout can lead to a missing or wrongly read question, so check the question count before you start.
- **Some questions stay as pictures** when their formulas or layout are too hard to write out correctly.
- **Scanned papers take longer**, and the result depends on the scan. Pen marks and cut-off words in the PDF stay in the question.
- **Only the English part is used** when a paper is printed in two languages.
- **Papers stay in one browser.** They don't move to your other devices, and clearing the browser's data deletes them.
- **It is made for a laptop or desktop screen**, not for phones.
- **PDFs can be up to 60 MB**, without a password.

## Why we made it

For most students, JEE Main is the first computer-based exam they ever take. Even in coaching centres, practice tests are usually given on paper with an OMR sheet. So on the day that matters most, the screen, the timer and the question palette are all new.

Many question papers are available as PDFs. What is missing is a free place to take them like the real exam.

ExamiNation is made for that: any paper you have, in the format you will face, before the real day. It is for the betterment of students, and it will stay free.

## Future improvements

**Marks and answers**

- Read the answer key or solutions from the PDF
- Check the answers and show the score as soon as the test ends
- Marking schemes of every exam, including partial marking in JEE Advanced
- See each question again with your answer and the correct answer
- Use AI to work out the answers when the PDF has none, clearly marked as AI answers

**Understanding your performance**

- Time spent on each question
- Score, accuracy and time for each subject
- Weak areas, chapter by chapter
- Mistakes sorted by type: not known, silly mistake or ran out of time
- Progress across all the tests you have taken
- A practice test made from your own wrong questions

**Reading papers better**

- Better reading of every exam's papers, until even small errors are gone
- AI reading for difficult, scanned and photographed papers
- Scanned questions written as real text, not only shown as pictures
- Removing pen marks and other people's answers from scanned papers
- Hindi and other languages

**More exams and more ways to use it**

- More exams, such as GATE, CAT and CUET
- The exact screen and rules of each exam
- Step-by-step solutions and hints after the test
- Expected percentile or rank from the score
- Sharing a paper with friends or a class, and comparing scores
- Tests that teachers can set for their students
- Accounts, so papers and results are on all your devices
- A layout for phones and tablets
- Use without internet

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer.

```
git clone https://github.com/VivekDahariya/ExamiNation.git
cd ExamiNation
npm install
npm run dev
```

Then open the address shown in the terminal, usually `http://localhost:5173`.

---

**Credits for the ready papers.** The three papers on the home page are only for demo. We do not own them. The questions belong to NTA (JEE Main and NEET) and the IITs (JEE Advanced). The JEE Main PDF is by eSaral, the NEET PDF is by PW (Physics Wallah), and the JEE Advanced PDF is the official one. All credit for them goes to them.

ExamiNation is an independent project. It is not connected with NTA, the IITs or any coaching institute.
