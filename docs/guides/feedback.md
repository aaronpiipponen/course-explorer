# Sending feedback

Send a problem report or suggestion from inside course-explorer, with a choice to make it a public GitHub issue.

## Open the form

On desktop **Feedback** sits beside **Docs** in the top bar. On a phone it shares the language row of the **More** sheet with **GitHub** and **Docs**.

The page opens on its own and is not a tab, so the tab you were reading stays where it is. **Return to app** at the top of the page goes back to that tab.

The page keeps the language of the open profile.

Answers, images, and the publication choice belong to the open page. Leaving the page or reloading it starts an empty form.

![The empty feedback form at the full window, with Type, Title, Message, Affected feature and Role above the Screenshots drop area, the Create public GitHub issue toggle and Submit feedback](/docs/screenshots/feedback-page.png)

## Fill the form

The form shows its questions in order. With the example questions the order is **Type**, **Title**, **Message**, **Affected feature**, **Role**, and **Screenshots**. A select begins at **Not selected** until you choose one of its options.

In that set of questions **Type**, **Title**, and **Message** are required. Select **Submit feedback** and a missing answer shows **Answer this required question.** beside its field. The form sends nothing until every required question holds an answer.

| Field | Limit | What it shows when the answer is too long |
|---|---|---|
| **Title** | 150 characters | **The answer is too long. Maximum length: 150 characters.** |
| **Message** | 10000 characters | The same sentence with 10000 in place of 150. |

The form sends nothing when an answer is too long.

## Add images

**Screenshots** takes up to three PNG or JPEG images, each at most 5 MiB. Select **Choose images** or drop the files on the area. Each chosen image becomes a row with its file name and a **Remove** button.

| Problem | Message |
|---|---|
| A fourth image | **Too many images for Screenshots. Limit: 3.** |
| An image above 5 MiB | **An image for Screenshots exceeds the size limit of 5242880 bytes.** |
| A file of another type | **Choose a PNG or JPEG image for Screenshots.** |

A refused image leaves the form as it was, and the images that already fitted stay in place.

## What becomes public

The toggle **Create public GitHub issue** decides whether the feedback also becomes a GitHub issue. Before you change the toggle, it follows the **Type** you choose. Choosing **Other** turns it off, and choosing another type turns it on. A choice you make on the toggle stays in force for the rest of the form.

The line below the toggle names what an issue includes, for example **The GitHub issue includes Type, Title, Message, Affected feature and any images in Screenshots. Other answers stay private.** The **Role** answer stays out of the issue.

Select **Submit feedback** to open the confirmation.

- With the toggle on, the confirmation reads **Create public GitHub issue?**, names the repository, and offers **Cancel** and **Submit**.
- With the toggle off, it reads **Submit feedback?** and states that no issue is created and the feedback is saved on this site. **Cancel** closes it, and **Submit** sends the form.

![The Create public GitHub issue? confirmation, naming the repository and the answers the issue includes, above Cancel and Submit](/docs/screenshots/feedback-confirmation.png)

**Cancel** writes nothing. Escape and a tap outside the confirmation do the same.

## After sending

The page shows **Feedback saved** and one of two outcomes.

| Outcome | Meaning |
|---|---|
| **GitHub publication pending** | The feedback is saved and its issue is waiting to be created. |
| **Saved as private feedback** | No issue is requested and the feedback is saved alone. |

**Return to app** leaves the page. The saved page shows the choice you made, not an issue link, because the issue may not exist at that point.

![The Feedback saved page, with GitHub publication pending below the heading and Return to app above it.](/docs/screenshots/feedback-saved.png)

## Limits and failed sends

A limit applies to how many submissions one browser may make in a rolling hour and how many the whole site may accept in the same hour.

| Situation | What the page shows |
|---|---|
| A submission beyond either limit | **Too many feedback submissions. Try again later.** and creates nothing. |
| Answers and images together larger than the limit | **Feedback is too large. Remove images or shorten the answers.** The form holds its answers and images. |
| A send that fails for another reason | **Could not submit feedback. Your answers are still in the form.** The form holds its answers and images for another attempt. |
| A form that cannot load | **Could not load feedback form. Reload the page to try again.** in place of the questions. |
