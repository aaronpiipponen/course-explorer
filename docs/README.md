# course-explorer documentation

course-explorer makes one university's public course offerings easier to search, compare and navigate, so a student can find the courses and the order that lead to a degree.

## The five tabs

The app opens on one of its tabs, and the tab controls switch between them. On desktop the controls sit in the top bar. On a phone a bottom bar holds the tabs and **More**.
The tabs are **Search**, **Compare**, **Prerequisites**, **Discover**, and **Structure of studies**.

A feature the site does not serve has no tab or control.

**Feedback** is not a tab. On desktop it sits beside **Docs** in the top bar, and on a phone it sits in the **More** sheet. [Using the app on a phone](/docs/guides/phone.md) describes the phone controls.

### Search

**Search** matches a query against a course's official code, its name, or the meaning of its teaching text. The results group under the search method that matched them.

Each result shows its official code and name, its credits, and whether the course is active. **Active only** leaves inactive courses out of the results.

A switch beside the results moves between **Courses** and **Modules and programmes**. The modules side finds a module or a programme by its own code or name or by the teaching content of its member courses.

A module row opens the module menu with its courses and its structure actions.

### Compare

**Compare** places two courses in the slots A and B and reports how they relate. The report holds five percentage meters and one verdict, from **Heavily overlapping** to **Unrelated**. It states that the comparison is course information analysis rather than official equivalence.

### Prerequisites

**Prerequisites** draws the prerequisite graph of one course. The **Recommended** toggle includes recommended prerequisites, and **Inferred** includes prerequisites found by analysis. Excluding a course blocks routes through that course, while its prerequisites can contribute through other branches. **Find minimum route** calculates a temporary route with the fewest credits beyond the chosen basis.

### Discover

**Discover** holds up to three lists drawn from a chosen basis. Discover shows the lists that are available.

- **Recommended courses** lists courses whose teaching text is similar to your courses.
- **Recommended modules** lists the modules and degree programmes whose courses are similar to yours.
- **Next courses** lists courses whose prerequisites your courses cover.

For **Discover**, the basis is your completed courses, every selected course, or your own custom list of courses.

**All covered** lists a next course when the basis covers every one of its prerequisites. **Partly covered** lists it when at least one is covered, including a course whose every prerequisite is covered.

Under **Partly covered**, a coverage meter appears for a category with course prerequisites, and a category without them shows no meter.

**Similar courses**, **Similar modules** and **What this opens** in a course or module menu open **Discover** with that course or the module's courses as the custom basis. The **?** drawer explains the basis, the list settings, the percentages, and the marks.

### Structure of studies

**Structure of studies** follows the official structure of each of its programmes. **Add programme** adds a degree programme or module at the end of the ordered list. Each top-level row holds a **⋯** menu with **Replace programme**, **Reset programme** and **Delete programme**.

A selected course that belongs to no programme or module appears under **Unplaced studies**.

![The Search tab with the Courses and Modules and programmes switch, the query field, the Filters button, and a list of five course results. Each result shows its official code and name, the Substring match mark, its credits, and an active label, with the five tabs, GitHub, Feedback, Docs, the profile control, and the language control in the top bar.](/docs/screenshots/search-course-list.png)

## Feedback

**Feedback** opens a page of its own and is not a tab. [Sending feedback](/docs/guides/feedback.md) explains the form, its images, and what becomes public.

## Official and inferred information

The app shows course and module information as the university publishes it. Prerequisites that the university lists are official prerequisites.

Prerequisites found by analysis of teaching text take part in the same drawing while **Inferred** is on. A course reached only through inferred occurrences carries the **inferred** mark. [Official and inferred data apart](/docs/architecture/boundaries.md#official-and-inferred-data-apart) states the separation.

A comparison states that it is course information analysis rather than official equivalence. A next course that is listed only because of inferred prerequisites carries the mark **inferred**. A recommended course's similarity meter shows the note **Teaching text includes derived translations** when the text compared on either side comes from a translation.

course-explorer is an independent project that is not affiliated with the university whose catalogue it serves, and the footer names that university. [License](/docs/reference/license.md) states the terms that apply to the university's curriculum material.

## Where to read more

**Studying**

1. [Quickstart](/docs/guides/README.md) walks through a first planning session. [Using the app on a phone](/docs/guides/phone.md) and [Sending feedback](/docs/guides/feedback.md) sit under it.
2. [Finding courses](/docs/guides/finding-courses/README.md) groups the guides for searching, comparing two courses, and discovering related courses.
3. [Planning studies](/docs/guides/planning-studies/README.md) groups the guides for prerequisites, the structure of studies, and editing it.
4. [Keeping and moving a plan](/docs/guides/profiles-and-plans/README.md) groups the guides for profiles, language, moving a plan, and importing a study plan from Sisu or Peppi.

**Running or changing the app**

1. [Architecture](/docs/architecture/README.md) explains how the browser app, the read-only web server, the prepared data, and the administration command fit together.
2. [Operations](/docs/operations/README.md) covers the administration command, the preparation stages, the datasets, and the administration console.
3. [Backend](/docs/backend/README.md) explains how the official catalogue and its derived text, vectors, and inferred prerequisites are prepared and served.
4. [Frontend](/docs/frontend/README.md) covers the browser app shell, the tab layouts, the structure editor, the prerequisite graph view, and the documentation wiki.
5. [Testing](/docs/testing/README.md) is read in the repository and describes the test boundaries, the local checks, and the solver fixtures.
6. [Reference](/docs/reference/README.md) explains how to read the vocabulary of the documentation, and the [Glossary](/docs/reference/glossary.md) defines every term.
7. [Development logs](/docs/experiments/README.md) hold the experiment runs behind the system: the questions, setups, measurements, results, and open questions.
