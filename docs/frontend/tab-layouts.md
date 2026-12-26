# Tab layouts

The Search, Compare and Discover tabs place their controls and their reports at the desktop, intermediate and phone widths.

## Search

### Running a search

Search runs on an explicit submit. Only a submitted query is sent, and the report follows the text that was submitted rather than the text in the field. An empty field submits nothing.

**Active only** and the language are part of the request, so a change to either re-runs the submitted query. The language change re-runs both submitted sides, and a change to **Active only** re-runs both submitted sides, each with its own `include_inactive`.

The stored filter values hold both sides' filters. **Prerequisites covered** is an exception. It sends its own coverage read while it is not **Any**. Every other filter narrows the held report in the browser without a request, in the report's order.

The tab holds two sides, `courses` and `modules`, and the stored `search.side` selects the one whose report it presents. One stored query feeds both sides.

The switch sends no request, because each side holds its own submitted request and its own report. A flip therefore shows the report the other side already holds, plays no entrance and leaves the other side's result list in place.

A module row belongs to one module version, so its member list and Discover actions follow the version the row shows.

The report arrives in the tier order of the backend. The tab draws each run of results that share a first match source as one tier under the name of that search method. A result lists every method that matched it. A query with no result shows an empty state.

### The filter panel

The **Filters** button opens the showing side's filter list.

The tab reads `/api/catalogue/filters` when it opens and shows a cached report at once. No filter has a search box, and a filter never changes the order of the results. **Active only** starts on.

The course cells are **Show**, **Credits**, **Academic year**, **Prerequisites covered** and, while the prerequisite option is not **Any**, **Coverage basis**. The module cells are **Show**, **Credits**, **Academic year** and **Type**.

- **Credits** appears when the catalogue states that side's credit range.
- **Academic year** appears when the course side states at least one course year and always on the modules side.
- **Type** appears when the catalogue states module types.

The **Academic year** cell starts on **Any**.

The **Credits** cell's track spans the showing side's result credit range, or the catalogue's bounds before a search has run, and courses and modules each have their own track.

During the first options load, **Type**, **Credits** and **Academic year** show skeleton bars at their final size. The loading line is announced to assistive technology while it stays hidden visually.

The **Coverage basis** cell opens and closes over the option switch's motion, 320 ms with the shared phone rise, and reduced motion draws it at once.

The **Prerequisites covered** choice sends one coverage read for the current course sets while it is not **Any**. It shows **Checking prerequisite coverage…** after a delay of 320 ms and stays closed when the answer arrives sooner. With reduced motion the change is one step and keeps the opening delay.

**Prerequisites covered** and **Coverage basis** are absent while the site's prerequisites switch is off, and inferred prerequisites count only while its inference switch is on.

On both layouts the **Coverage basis** cell keeps **Completed** and **Selected** (fi **Suoritetut** and **Valitut**).

### Result rows and module rows

Each result row arranges its parts according to the viewport width.

A module row holds the type word, the code, the name and the match marks, and it carries no activity label. It shows the selected version's credit amount when that version states one, and it shows no placeholder when none does.

The count line names courses on the courses side and modules and programmes on the modules side.

The empty text names the narrowing filters first on both sides, falling back to **No courses match this search.** on the courses side and **No programmes or modules match this search.** on the modules side.

A module row opens the module action menu in place of the course menu.

- **Show courses** is disabled until the row's one structure read settles, and then opens the shared member overlay.
- The overlay lists the member course identities the structure report names, in the report's order, resolved against the course cards the same report carries, so no browser file decides membership.
- A module with no projectable structure shows the empty list.
- The read starts when the menu first opens and never on mount, one read runs at a time, and a failed read waits for the next opening.
- **Similar courses**, **Similar modules** and **What this opens** wait for the same read and send the same member set as the custom basis.

### Search on desktop and tablet

- **Column.** On a desktop viewport the search bar, the open filter panel, the result groups and each result row share one column of the same width, centered in the pane.
- **Search bar.** The search bar holds the **Filters** button inside it at the right, before the submit button.
- **Switch row.** The switch sits in its own row between the bar and the results. It reads **Courses** and **Modules and programmes**.
- **Help button.** The **?** help sits outside the column to the right of the bar, centered vertically against the bar, and takes no width from the column. At 681 to 760 px the gap between the bar and the help button is 4 px, so the button sits inside the viewport.
- **Course name.** A course name stays on one line in its row, and the shared course menu carries the complete name at any length.
- **Filter panel.** The **Filters** button opens the showing side's filter list in a disclosure panel between the bar and the switch row.
- **Filter grid.** The panel lays its labeled cells in a grid. On a desktop viewport from 1416 px it has three equal columns. At 1000 to 1415 px it has two columns aligned to their outer edges. At 999 px and below it has one centered column.
- **Academic year cell.** On a desktop viewport the **Academic year** cell offers the stored years newest first.
- **Filter options.** On desktop and tablet, at 681 px and wider, the filter options read as the table below.

| Filter | English options | Finnish options |
|---|---|---|
| **Show** | **Active only**, **Hide completed**, **Hide selected** | **Näytä** with **Vain aktiiviset**, **Ei suoritetut** and **Ei valitut** |
| **Prerequisites covered** | **Any**, **Partly covered**, **All covered** | **Esitietojen kattavuus** with **Mikä tahansa**, **Osittain** and **Kokonaan** |
| **Type** | **Any**, **Module**, **Programme**, **Grouping** | **Mikä tahansa**, **Moduuli**, **Tutkinto**, **Ryhmitys** |

- **Filter fitting.** At desktop and tablet widths every row fits its cell on one line without horizontal overflow at 1900, 1279, 1100, 1000 and 999 px and at every tablet width from 681 to 999 px in both languages and on both sides.
- **Result row from 1200 px.** A result row holds the comparison slot badge, the code, the name, the match marks, the credits with the activity, and the selected or completed badge on one line. The name takes the spare width.
- **Result row from 681 to 1199 px.** The row sets the code and the comparison badge on the first line, the full title on one line on the second, the credits, the activity and the state on the third, and the match marks on the fourth. All four lines share the left edge of the card. The title is cut by an ellipsis where the row is narrower than it, and the course menu carries the complete name.
- **Module row from 1200 px.** The row lays out the code, the name, the match marks, the credit and then the type word, with the name taking the spare width. The type word and the credit are separate cells, the type word shrinks with an ellipsis and the credit keeps its content width.
- **Module row from 681 to 1199 px.** The code and the facts cell share the first line, the name takes the second and the marks close the row. The facts cell holds the type word and the credit without wrapping, the type word shrinks with an ellipsis and the credit keeps its content width.

### Search on a phone

- **Search header.** On a phone the Search controls become a fixed header above the results. A border separates that fixed header from the results scroller.
- **Before the first search.** At a phone width the search box sits in the middle of the tab while no report, loading state or error is shown. Before the first search the tab holds the search box with its **Filters** button and magnifier, the switch and the **?** button.
- **After a search.** A search puts the box at the top of the tab and the results scroller under it.
- **Search box.** The box is one bordered surface, and that border marks focus while the field has focus. It holds the magnifier, the growing query field and a 35 by 35 px submit button. Press Enter or select the magnifier button to run the search.
- **Switch label.** On a phone the switch reads **Courses** and **Modules**.
- **Control row.** Below the box, outside its outline, the switch, the sliders **Filters** control, the **?** control and the left-aligned result count sit on one row that wraps within the width, with the switch first. The **Filters** control has the accessible name **Filters** or **Filters ({count} set)** with a count.
- **Filters control.** The **Filters** control opens the same filter list as **Search options** in a phone sheet. Closing the sheet on a dismissal returns focus to the button, while a sheet closed by a tab change leaves focus where it is.
- **Filter grid.** The phone **Search options** sheet lays its labeled cells in one centered column.
- **Academic year cell.** On a phone the list is reversed, with **Any** last, and opening it starts at the bottom of the list.
- **Show filter.** The course **Show** row reads **Hide** with **Inactive**, **Completed** and **Selected**, and the modules **Show** row reads **Hide** with **Inactive**. The Finnish values are **Piilota** with **Vanhat** and, on the courses side, **Suoritetut** and **Valitut**.
- **Show chips.** A highlighted chip hides its named courses. **Inactive** carries the **Active only** flag, and **Completed** and **Selected** carry the hide flags.
- **Phone options.** On a phone **Prerequisites covered** reads **Any**, **Partly** and **All** in English and **Kaikki**, **Osittain** and **Kokonaan** in Finnish. **Type** reads **Any**, **Module**, **Programme** and **Grouping** in English and **Kaikki**, **Moduuli**, **Tutkinto** and **Ryhmitys** in Finnish. Every **Any** option in a phone filter, the **Academic year** lists included, reads **Kaikki** in Finnish.
- **Filter fitting.** At 360 px on a phone every filter row fits the sheet in both languages on both sides on one line at its content width, without wrapping and without a sideways scroll. The switches keep their content width rather than spanning the sheet.
- **Result row, first line.** At a phone width the row sets the code, the comparison slot badge, the selected or completed badge and the activity on the first line, with the activity at the right.
- **Result row, second line.** The name and its credits share the second line, the name takes the width before the credits and stays on one line with an ellipsis when it is longer, and the match marks close the row.
- **Result row, spacing.** The code and the name begin at one left edge. Adjacent result cards are separated by a small gap. The course menu scrolls within the screen when its content is taller than the viewport.
- **Module row.** At a phone width the row hides its type word, keeps the credit on the code's line in the 10 px muted monospace credit style, clamps the name to two lines and closes with the marks. Its accessible name still names the type.
- **Module menu.** At a phone width the module menu opens as the sheet from the bottom edge of the window.
- **Tapped result.** A tap on a result centers it between the header and the action menu and opens the course menu, with temporary space below the list when the card cannot otherwise reach that position. The scroller is the only vertical scroll owner, and it holds the error notices and the results.

### Search notices and failures

- **Semantic failure.** A report whose query embedding request failed carries no semantic match, and the tab shows the notice **Semantic search is unavailable. Showing matches by code and name only.** above the results and draws the lexical matches as usual. The notice belongs to that report alone. The next submitted search, a language change or a change to **Active only** replaces it, and a search that reaches the service shows no notice.
- **Unavailable topic match.** An unavailable topic match is not a failed search, so the tab lists the results rather than an error.
- **No semantic matching.** A site that serves no semantic matching runs the lexical methods alone, never asks the embedding service for a query vector, and shows neither the semantic help item nor the notice. Its **?** drawer explains the three methods it serves.
- **Loading and errors.** While a search runs, placeholder rows fill the results area. A failed search shows a notice with a short summary and the supplied detail under **Original technical detail**.
- **Empty text.** When no course matched while a filter narrows the list, the empty text reads **Nothing matches these settings. Consider changing** followed by the narrowing filters. When no course matched while semantic search is unavailable, the notice appears above that empty text.

## Compare

### Running a comparison

The **?** control sits at the right of the verdict row and opens the comparison help drawer. It is there with empty or filled slots.

The comparison holds two slots, A and B. A course joins the first empty slot, and a course that already holds a slot is refused. While both slots are full, the app asks which of the two slots takes the course that was picked. Choosing a course that holds the other slot clears that slot.

A comparison that the shared read cache already holds is shown again without a server read. [Browser state](/docs/frontend/browser-state.md#async-reads-cancellation-and-request-identity) states the cache key a pair is held under.

Each occupied slot reads its own course summary, so replacing one slot reads only the course that takes it and leaves the other course's card in place.

Before both slots hold a course the verdict reads **Select two courses to compare**, and a pair the application cannot analyze reads **not available** in place of a verdict. While a changed pair is read, the verdict reads **Comparing courses…**, each meter shows a dash in place of a percentage, and each bar holds its position. The bars move to the values of the returned report. A pair with an empty slot clears the meters.

An empty slot is one dashed surface that reads **+ Course A** or **+ Course B**, and the whole surface opens the picker.

The five meters form one bordered surface. Each meter row puts the label and its description at the left and the percentage at the right on the first line, with the bar across the width on the line below.

### The picker

The picker fills the tab area from 8 px below the top edge to 8 px above the bottom bar, with an 8 px margin on each side. Its header stays in place and names the slot it fills as **choose course A** or **choose course B**, with **Close** at the right.

The picker closes when a course is chosen, on Escape and on a press outside it. While it is open the rest of the tab fades back.

The picker lists every course whose code or shown name contains the typed text. Each result is one bordered row. The whole row picks the course. The result list scrolls in the space below.

### Compare on desktop

- **Empty slot.** On a desktop viewport the empty slot surface is at least 162 px tall.
- **Search field.** At a width above 680 px the outlined search field holds the magnifier, the text and **Active only** at its right.
- **Picker result row.** On a wider viewport the credits sit on the first line with the code.

### Compare on a phone

- **Slots.** At a phone width the two slots stack in one column.
- **Filled slot.** A filled slot is one bordered surface with a head row above a course band. The head row carries the slot letter A or B in a 28 px square at the left and the **Replace** and **Remove** controls at the right, each at least 36 px tall. The course band holds the code, the full wrapped name at 15 px, the credits and the activity, and the selected or completed badge below them.
- **Empty slot.** At a phone width the empty slot surface is at least 72 px tall.
- **Search field.** At 680 px and below the outlined field holds the magnifier and the text, and **Active only** sits below it outside the outline.
- **Picker result row.** On a phone the code and action label share the first line and the name, clamped to two lines, follows, with the credits omitted.

## Discover

### Lists and availability

Discover presents the three lists, their settings and their result rows on every viewport width.

Discover holds three lists: **Recommended courses**, **Recommended modules** and **Next courses**, in that order of tabs. Its settings are the list, the basis (the completed courses, every selected course, or a custom list), the activity scope, and, for next courses, the prerequisite mode. The module list adds a **Type** choice and carries the activity scope in its request.

**Partly covered** and **Partly** are the labels of the `AT_LEAST_ONE` mode, whose saved value is `at_least_one`. [Discovering courses](/docs/guides/discover.md#coverage-and-activity) states the rule of that mode. The mode belongs to Next courses alone.

- **Recommended lists.** **Recommended courses** and **Recommended modules** are available while the embedding switch is on.
- **Next courses.** **Next courses** is available while the prerequisites switch is on.
- **Effective list.** The effective list is the stored list when it is available, otherwise the first available list.
- **First visit.** A profile with no stored list starts on **Recommended courses**, so a site with the embedding and prerequisite switches both on opens there, and a site that serves only **Next courses** opens there.
- **Prerequisites off.** A site with prerequisites off and embeddings on offers the two Recommended lists and sends no next-course request.
- **Both off.** A site with both switches off has no Discover tab.
- **No embeddings.** On a site that serves no embedding features and serves prerequisites, the tab shows the next-course list. Its controls write the basis, the prerequisite mode, the activity scope and whether the basis is expanded. The tab never writes the saved list value, so a profile that saved a hidden list shows the first available list there.

### Requests and controls

Each Discover request carries the list and settings that determine its result.

The next-course request carries only the chosen basis list: `selected_courses` under **Selected**, `completed_courses` under **Completed**, and `custom_courses` under **Custom**, with the unused lists empty. It also carries the basis, the activity scope, the mode and the inference flag, and inferred prerequisites take part on a site that serves inference features.

The recommendation and recommended-modules requests share one shape carrying the same chosen-list fields, the basis, the display language and the activity scope, and neither carries a mode or an inference flag. The request key contains the chosen list only, so selecting a course outside the chosen basis starts no request.

The controls row begins with **Filters** and holds the mode, the **Selected** filter, the module **Type** switch and **Active only**.

- **Active only.** It starts on and sits on every list.
- **Selected filter.** The **Selected** filter offers **Any**, **Selected** and **Not selected**, starts on **Any**, and sits on **Next courses** and **Recommended courses** only. It keeps selected courses, removes them, or keeps all, narrowing the held rows without a request. It reads the live selected course set, so a course selected while the list is open narrows the rows without a staged commit or a request.

An empty chosen basis sends no request and shows its prompt: **Select or complete courses in any tab to get suggestions.** for the completed and selected bases, and **Add a course to the custom basis to get suggestions.** for an empty custom list.

A report for a list and request that the browser already holds is shown without a server read, so a change elsewhere in the profile starts no Discover read and the app leaves the result rows in place.

Marking a course completed changes the completed list under **Completed** and sends one request carrying only that list.

### Results and meters

The results keep the backend order, each course row carries its prerequisite coverage meters or its similarity meter, and the chosen list, mode, basis and scope are saved.

Adding a course to comparison from a result row marks its card with the slot letter, starts no Discover read and leaves the result rows in place with no loading placeholder.

Each list opens with a tier heading that carries a leading `//`, its name and the result count, such as `// next courses · 3`, `// recommended for you · 1` or `// recommended modules · 2`. The two Recommended headers carry the note **Similarity analysis is based on official teaching text and derived translations** to the right of their rule.

A next-course row carries a **Required** meter for each category that holds course prerequisites and a **Recommended** meter for the other, each showing the share of the best-covered prerequisite option your basis covers in that category as a whole percentage. A category with no course prerequisites shows no meter.

Under **All covered** a row carries no coverage meter, and the freed width goes to the course name. A coverage meter appears in the **Next courses** list alone.

Under a site that serves inference features a next course that depends on inferred prerequisites carries the **inferred** mark beside its code on a phone and with the credits and activity on a wider viewport. On a site that serves no inference features no row carries the **inferred** mark, and **Next courses** reads the official prerequisites alone.

A next-course list whose eligibility used the configured assumed credit value shows the **Assumed credits used** caption beside its heading, and the basis total shows it when the total counts a course with no official credit amount.

A **Recommended courses** row carries one **Similarity** meter, and hovering it shows **Teaching text includes derived translations** when the teaching text compared on either side comes from a translation. A **Recommended modules** row carries one **Similarity** meter.

While a new request loads, a changed report is staged: the held rows dim and leave over 180 ms, the new rows rise over the shared 240 ms phone rise once loaded, and the basis row stays still. The loading line is visually hidden and reads **Calculating next courses…**, **Calculating recommendations…** or **Calculating recommended modules…**. With reduced motion the new report commits at once.

The skeleton rows show while no list is held and while a local filter is pending, and the empty prompt appears in the results area only once results settle.

When nothing qualifies, the results area names the settings that narrow the list, such as **Nothing matches these settings. Consider changing Active only or Type.** A course list with no narrowing setting shows **No course matches these options.**

A module list whose report holds no row shows **No module is close enough to your basis to be recommended.** while **Active only** is off and names **Active only** and never **Type** while it is on. A module report the **Type** choice leaves empty names **Type**, and one whose closest modules all sit in the structure shows **The closest modules are already in your structure of studies.**

A failed request shows an alert in place of the list.

The module list reads one complete report and adds no request field for the profile's structure. Each module row draws the cells of a course row, with its type where a course shows its activity, and it opens the module menu.

The **Type** choice offers **Module**, **Programme** and **Grouping** with **Any** last and starts on **Module**, the study module type. It narrows the held report without a request and saves the choice with the profile. It shows skeleton rows until the structure session has loaded the open profile's structure, and it shows the session's error in place of the rows when that read fails.

A row is one module card with its type word, the code, the name, the selected version's credit amount when it states one, and one **Similarity** meter. The card is the shared compact result card with the type word and the credit in its meta cell, and the meter sits in its own column beside the card until the row stacks it under the card at 850 px and below.

Selecting anywhere in the row opens the module menu, whose **Show courses** and Discover actions **Similar courses**, **Similar modules** and **What this opens** read the member list the same way the module search row does. A module the structure of studies holds at any depth is left out.

### Custom basis

A **Custom** basis shows one **Edit basis** chip beside the course chips, or in the empty basis line. The chip opens the basis overlay with the shared narrowing course picker in place of the read-only course list, and each resolved basis course carries a trash control beside its row whose accessible name names the course.

Typing in the search swaps the list's content inside its frame to the matching courses. A search row for a course already in the basis carries the current-row tint and offers **- remove** in place of **+ add**, so the same row removes it without closing the search.

Each custom basis row enters and leaves with the structure drawer list motion of height and opacity over 0.45 s with the shared phone rise ease, and neighboring rows slide to their positions. The framed list holds its place as an empty bordered box.

Typing swaps the chosen rows for the matching results inside that frame, and the results draw with the shared fade and lift and no own panel border, background or shadow. The results close with the same fade and lift, and the chosen rows fade back in after the visibility transition ends.

A press outside the search clears it with that closing motion.

Escape while the search has text clears the query and leaves the overlay open, and Escape without an active search closes the overlay.

Reduced motion draws the end state at once.

Additions and removals save at once while the lists behind keep their basis, and the lists recalculate once when the overlay closes. An emptied list sends no request.

The basis chips name the first four courses, and a chip reading `+{count} more` opens the full list in a bounded picker. The list is framed by a border, keeps one bordered row per course, and scrolls with the shared thin accent scrollbar.

The basis and custom basis rows highlight on hover with the picker result rows' highlight, and an open basis row keeps its purple open fill.

### Discover on desktop and tablet

- **Prerequisite mode.** On desktop the prerequisite mode reads **All covered** or **Partly covered**.
- **Type switch.** On a desktop viewport the bare module **Type** switch sits in the controls row and a screen reader names it **Type**. The desktop **Type** switch shares the **Type** option labels with Search, which are **Mikä tahansa**, **Moduuli**, **Tutkinto** and **Ryhmitys** in Finnish.
- **Basis row.** The basis row on a desktop viewport puts the **Based on** label, the basis switch and a middle dot with the count, such as **Based on Completed · 2 courses**, **· 1 course** or **· no courses**, before the course chips and **+{count} more**.
- **Basis chips.** The row shows up to four course chips, as code and name on desktop.
- **Result row.** On a desktop viewport a result row fills the aligned column, its course name stays on one line, and its meters keep their own columns.
- **Result row from 681 to 1199 px.** A result row holds the course title on one line. The card and the meters sit side by side from 851 to 1199 px, and below 851 px they stack in one column, where the code, the name and the meter label share one left edge.
- **Custom basis overlay.** On a desktop screen the expanded overlay fills its fixed-height card.
- **Course menu.** On a desktop viewport the menu opens below that row when it fits there, above it when it fits above, rests at the nearest top or bottom window edge when neither side holds it, and starts at the top of the window inside its scrolling wrapper when it is taller than the window.

### Discover on a phone

- **Sticky header.** At a phone width a sticky header holds a button for each available list, with a settings icon at the right.
- **Settings sheet.** The settings icon opens a sheet above the bottom bar with titled, centered groups: **Prerequisites covered** on **Next courses**, **Basis**, the module **Type** choice and **Show**, and the **?** help.
- **Show group.** The **Show** group holds the **Selected** filter beside **Active only** on the two course lists and **Active only** alone on **Recommended modules**.
- **Prerequisite mode.** On a phone the prerequisite mode reads **All** or **Partly**.
- **Type switch.** On a phone the module **Type** switch sits under its **Type** caption in the discover options sheet. The phone **Type** choice uses the same phone option set as the Search **Type** switch.
- **Other phone options.** The other phone options keep **Active only** (fi **Vain aktiiviset**).
- **Selected filter label.** The **Selected filter** reads **Any** in English and **Kaikki** in Finnish.
- **Sheet closing.** The sheet closes when the tab content leaves the phone width and returns closed when the width returns, without moving focus to a hidden trigger. It closes when the tab changes without moving focus.
- **Help button.** The **?** sits at the bottom right.
- **Basis row.** On a phone the basis row shows the basis name in place of the switch.
- **Basis chips.** The row shows up to four course chips, as code alone on a phone.
- **Result row.** At a phone width a result row stacks the course card above its meters inside the row's own border.
- **Result card.** The card uses the same three-row layout as a search result: the code, the comparison slot badge, the selected or completed badge and the activity on the first line, the course name on one line with an ellipsis beside the credits on the second, and the match marks across the row.
- **Inferred mark.** A next course that depends on inferred prerequisites carries the **inferred** mark beside its code on the first line.
- **Similarity note.** A recommendation whose teaching text includes a derived translation shows **Teaching text includes derived translations** when its **Similarity** meter is hovered.
- **Module row.** Discover module rows hide the type word on a phone while the accessible name still names the type, and the credit sits on the code's line in the 10 px muted monospace credit style. The name stays on one line with an ellipsis, and the meter closes the row.
- **Basis chips.** At a phone width the basis chips show the course code alone, and the expanded basis list wraps each name instead of cutting it.
- **Expanded basis.** The expanded basis opens in a picker that fills the tab area, and its list fills the space below the total line and scrolls there with the shared thin scrollbar.
- **Basis rows.** Each basis row is a bordered card that opens the course menu, with a small gap between rows. A tapped basis row centers between the list top and the action menu, with temporary space below the list when needed. The whole row, meters included, opens the course menu.
- **Course menu.** On a phone the course menu opens as the course sheet from the bottom edge of the window.
- **Custom basis Active only.** On a phone the **Active only** control sits at the top of the results content and moves with them.

### Help drawer

The **?** drawer explains the open list's settings, and its percentages, which are the two coverage meters of a next course, the similarity meter of a course recommendation, or the similarity meter of a module recommendation, together with the marks the site serves.

On a site that serves no inference features the drawer's marks section explains **selected** and **completed** alone. On a site that serves no embedding features the drawer explains the served list settings without a similarity percentage.

The module list explains **Type** beside **Active only** and carries no marks section. Its similarity entry links the Recommended modules section of [Recommendations](/docs/backend/search-and-discovery/recommendations.md#recommended-modules).

## The reads behind the layouts

The reads behind these tabs and the stored state are described in [Browser app](/docs/frontend/browser-app.md) and [Browser state](/docs/frontend/browser-state.md).
