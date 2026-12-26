# Searching courses and modules

The Search tab finds courses and modules by code, name or topic and lets you narrow the results.

## Running a search

Use **Search** when you know a course code, part of a name, or a topic. Choose the side that matches what you want.

- **Courses** finds individual courses, with their codes, credits, activity and plan state. Use it to mark a course completed, open its prerequisite graph, or add it to comparison.
- **Modules and programmes** finds a study module, a degree programme or a grouping as one entry. Use it to see the courses a module holds and to add the module to your plan.

1. Open **Search**.
2. Choose **Courses** or **Modules and programmes**.
3. Type a code fragment, a name or a topic into the field.
4. Press Enter, or select the magnifier beside the field, to run the search. Editing the text alone does not run it, and an empty field runs nothing.
5. To look at the other side, switch the side switch. The two sides share the typed query and each holds the results of its own submitted search. Press Enter again on that side if you have not searched there.

The courses side searches the course code, the name shown for the course and the teaching text. The modules side searches a module's own code and name, and the teaching text of its member courses.

A course name or code never finds the module that holds the course.

## Filters

Filters narrow the results already on the page. Change a filter and the list updates at once.

Only **Active only** runs the submitted search again. A filter never changes the order of the results.

1. Select **Filters** to open the filter list for the showing side. On a phone, use the sliders control under the query field.
2. Set the options you need. The **Credits** handles update the list while you move them, and the pair is saved when you release a handle.

The **Filters** control shows a count when settings differ from their defaults.

**Active only** appears on both sides and starts on. It shows active courses. On the modules side, it leaves out a module whose member courses are all inactive.

Turn it off to include inactive courses and modules. A change to **Active only** or to the app language runs the submitted search again.

### Course filters

| Filter | What it does | When to use it |
|---|---|---|
| **Hide completed** | Hides every completed course. Every completed course is also selected. | To drop courses you have finished, for example before looking for what to take next. |
| **Hide selected** | Hides every selected course. | To see only courses not in your plan. |
| **Credits** | Two handles set a minimum and a maximum. The results update as you move a handle. | To narrow by credit size, for example to find a small course or a large one. |
| **Academic year** | Starts on **Any**. A chosen year shows only courses whose stored years include that year. | To see what runs in a particular academic year. |
| **Prerequisites covered** | **Any**, **Partly covered** or **All covered**. The **Coverage basis** choice appears when the option is not **Any** and is **Completed** or **Selected**. | To answer what you can take next, with **Hide completed** on. |

**Hide completed** alone leaves courses you selected but have not completed visible.

A course with no credit value is visible at every position. A course whose credit range overlaps the chosen range is visible.

The **Academic year** list offers **Any** first, then the stored years with the newest first.

With **Hide completed** on, **All covered** lists courses whose prerequisites your set fully meets. **Partly covered** lists every course where your set meets at least one prerequisite, including fully covered courses. This answers what you can take next.

A course with no prerequisites appears under both covered options. A course whose only prerequisites cannot be resolved to concrete courses is hidden by both.

**Credits** appears when the catalogue states that side's credit range, and **Academic year** appears when it states at least one course year. The **Prerequisites covered** choice appears where prerequisite features are available, and inferred prerequisites count where inference features are available.

Choosing **Partly covered** or **All covered** checks the current course sets. The list shows **Checking prerequisite coverage…** while it waits for the answer.

### Module filters

| Filter | What it does | When to use it |
|---|---|---|
| **Credits** | Two handles set a range over a module's target credits. | To choose modules by their target credit extent. |
| **Academic year** | Starts on **Any**. A chosen year shows the newest matching version that holds that year, including a module that exists only in that year. | Choose a year to see the version offered in that year, or **Any** to see the best matching version across years. |
| **Type** | **Any**, **Module**, **Programme** and **Grouping**. | **Module** for study modules, **Programme** for degree programmes and **Grouping** for grouping modules. **Any** includes all types. |

A module with no credit value is visible at every position.

**Any** shows the version the search report ranks first among the module's matching versions.

**Type** appears when the catalogue states module types. **Academic year** is available on the modules side.

![The Search tab after a query with the filter list open above the course results, showing Active only, Hide completed, Hide selected, the Credits range, the Academic year choice and the Prerequisites covered choice](/docs/screenshots/search-filters.png)

## The match methods

The app runs every match method available for the query and merges the matches into one entry per course, so a course appears once with every method that matched it.

The methods run in a fixed order, and a result's first mark names the method that placed it in its group.

| Method | What it finds |
|---|---|
| **Exact code** | A course or module whose full code is one word of the query. Separate several codes with spaces or commas to search for them together. |
| **Substring** | A course or module whose code or shown name contains the query, ignoring case. |
| **Fuzzy search** | A course or module whose shown name is close to the query, so a typo or a different word order can match it. |
| **Semantic** | A course whose teaching text is about the topic of the query, even when the text shares no word with the query. On the modules side, it compares the query with the teaching text of the module's member courses. |

On the modules side, **Exact code**, **Substring** and **Fuzzy search** read the module's own code and name alone. **Semantic** reads the teaching text of its member courses.

A module is never found through the code or name of a member course.

**Semantic** is absent where topic matching is unavailable.

The **?** control opens **About these options**, which explains the showing side's options and match methods. It links to the sections that explain them.

## Reading the results

The line above the results states the count, such as `5 courses` or `2 modules and programmes`. Results are grouped under the method that matched them first, in method order. Each group lists active courses before inactive ones.

Every course result shows:

- its official code and name
- its credits or **Credits unknown**
- whether the course is **active** or **inactive**
- the marks at the end for every method that matched it, with the first mark naming the method that placed it in its group
- **selected** or **completed** when the course belongs to your course sets
- the letter of its comparison slot when it holds one

Selecting a course result opens the shared [course menu](/docs/guides/README.md#shared-course-state).

![The Search tab after the query DEMO with five courses in the substring group, each showing its code, name, credits or Credits unknown, active state and a Substring mark](/docs/screenshots/search-course-list.png)

### A worked example of match marks

The example courses used here are invented.

Search `relay laboratory` on **Courses**. **DEMO.LAB.201 Fictional Relay Laboratory** appears first under **Substring**, with three marks: **Substring**, **Fuzzy search** and **Semantic**.

The phrase in its name gives the **Substring** match. Because that method comes first in the method order, the row sits in the **Substring** group. Its name is also close enough to the query for **Fuzzy search**. Its teaching text is about relay laboratory work, so **Semantic** matches it too.

A course that shares only the topic of a query, with none of its words in the code or name, appears under a **Semantic** group with the **Semantic** mark alone. A result whose only mark is **Exact code** appeared because its full code is one word of the query.

### Narrowing a long result

A short query can match many courses. In the example dataset, `DEMO` matches all five active courses, as the screenshot above shows, because every code contains `DEMO`. To narrow a long list:

1. Turn on **Hide completed** to drop courses you marked completed, and **Hide selected** to drop every course in your selection.
2. Set **Prerequisites covered** to **All covered** or **Partly covered**, and choose **Completed** or **Selected** as the coverage basis.
3. Add **Credits**, **Academic year** or **Type** (on the modules side) to narrow further.

For example, mark DEMO.SIGNAL.101 completed, search `DEMO`, turn on **Hide completed**, and set **Prerequisites covered** to **All covered** with **Completed** as the basis. The list shows DEMO.LAB.201, DEMO.GRID.101 and DEMO.NOTE.101.

DEMO.LAB.201 qualifies because its prerequisites accept either DEMO.SIGNAL.101 or DEMO.GRID.101. DEMO.GRID.101 and DEMO.NOTE.101 have no prerequisites. DEMO.OBS.301 is hidden because it requires both DEMO.LAB.201 and DEMO.SIGNAL.101.

Switch to **Partly covered** and DEMO.OBS.301 appears, because DEMO.SIGNAL.101 covers one of its two prerequisites. Without **Hide completed**, DEMO.SIGNAL.101 is listed too, because its own prerequisites are covered.

The inactive DEMO.SIGNAL.001 is absent while **Active only** is on. Turn **Active only** off to include it.

## Modules and programmes

Use **Modules and programmes** when you need a whole study module, degree programme or grouping. Use **Courses** when you need one of the courses inside it.

1. Choose **Modules and programmes**.
2. Type the module or programme code, name or topic and press Enter.
3. Read the row. It names the official type, **module** or **programme**, with the code, name, target credits when stated, and every method that matched it. Select the row to open its action menu.

In the example dataset, a search for `relay` lists **DEMO.LAB Fictional Relay Laboratory Module** and **DEMO.PROG Fictional Relay Studies Programme**, each marked **Substring** and **Fuzzy search**. A module appears once, and the **Academic year** filter chooses which version the row shows.

![The Modules and programmes side after the query relay, showing two results under the substring group: DEMO.LAB Fictional Relay Laboratory Module and DEMO.PROG Fictional Relay Studies Programme, both marked Substring and Fuzzy search with their target credits and types](/docs/screenshots/search-module-list.png)

The module action menu holds the module's courses, its structure actions and its Discover actions. The structure actions change with where the module is in your plan.

| Where the module is | Structure actions in the menu |
|---|---|
| Not in your structure | **Add to Unplaced studies** adds it, and **Add as a programme** adds it as a programme. |
| In Unplaced studies | **Remove from Unplaced studies** takes it out, and **Add as a programme** adds it as a programme. |
| Inside a programme or module | **Move to Unplaced studies** moves it out, and **Add as a programme** adds it as a programme. |
| A top-level programme | **Move to Unplaced studies** moves it to Unplaced studies, and **Remove as a programme** takes it out of the programme list. |

**Show courses** opens the list of member courses the module holds at any depth, with **Add all module courses to structure**.

![The module action menu open on the DEMO.LAB row in the Search tab, with the Discover actions, the structure actions for the module's place and Show courses](/docs/screenshots/module-menu.png)

![The course list that Show courses opens for DEMO.LAB, showing its total of four courses, the Add all module courses to structure button and one row for each member course](/docs/screenshots/module-course-list.png)

**Similar courses**, **Similar modules** and **What this opens** open **Discover** with the module's courses as the custom basis. [Discovering courses](/docs/guides/discover.md) explains the three lists.

## Empty results and messages

| State | What the tab shows | What to do |
|---|---|---|
| No course matches | **No courses match this search.** | Try a shorter code fragment or a topic, or turn off **Active only**. |
| No module or programme matches | **No programmes or modules match this search.** | Try the module's own code or name, or switch to **Courses** to look for a member course. |
| A filter narrows the list to nothing | **Nothing matches these settings. Consider changing** followed by the narrowing filters, such as **Active only** or **Credits**. | Clear or loosen the named filter, for example set **Prerequisites covered** back to **Any**. |
| Topic matching is unavailable | **Semantic search is unavailable. Showing matches by code and name only.** The code and name matches are listed below. | Run the search again to try topic matching again. Changing the app language or **Active only** also runs it again. |
| The search fails | A notice with a short summary and **Original technical detail**. | Run the search again, or read the detail under **Original technical detail**. |

## What the app remembers

The query, the showing side, the filters and **Active only** belong to your [profile](/docs/guides/profiles-and-language.md), so they are in place after a reload and in another browser tab.

A move between app tabs shows the same result lists. A reload or a profile switch starts with no results until you search again.

How the methods match a query and merge their results is described in [Search](/docs/backend/search-and-discovery/search.md).
