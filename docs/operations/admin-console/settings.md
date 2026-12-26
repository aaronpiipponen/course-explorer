# Settings

The Settings tab edits the site's settings files and holds the dataset roles and maintenance panels.

## Panel order

The **Configuration** editor spans the tab first. Then come the **Datasets** panel, **Backups**, **Rebuild** and **Worker provisioning**, and **Feature switches** last.

![The Settings tab with the configuration file list, the Datasets panel, the backup list, the two rebuild actions, the worker provisioning form and the three feature switches](/docs/screenshots/admin-console-settings.png)

## Configuration editor

The **Configuration** panel edits the values of one settings file at a time. It opens with no file selected and shows **Select a file to edit its keys.** The list names the subsystem files and the environment file. A subsystem file holds non-secret settings, including site and worker identity, and the environment file holds credentials.

1. Select a file in the list.
2. Edit the value in the text field beside its key.
3. Select the save control, which names the open file (**Save config/web.toml** for the web settings file).

Every key of the open file appears with its value. A string value edits its own contents, and a number, on/off value, list or table edits JSON text. The save control is disabled while the file has no changed value.

Before the first write, the panel checks every changed value. A change to a number, on/off value, list or table that is not valid JSON stops the save before any key is written, and the notice names the key.

A save of `CURRENT_ACADEMIC_YEAR` or `ACTIVE_ACADEMIC_YEAR_WINDOW` in `config/curriculum.toml` also refreshes the stored activity of every course in every present dataset role and, when no Selected dataset is enrolled, of the configured bootstrap database. The save is refused while any preparation stage runs. A database failure after the file is written is reported, the saved key is in the file, and selecting save again applies the refresh again.

The save writes the changed keys one at a time in the order the file lists them. If one key is refused, the keys before it are saved and the rest are unsaved. The panel shows the failure and states how many of the changed keys are saved. Selecting the save control again retries the unsaved keys. When every changed key is saved, the panel states **All changed keys are saved.**

The affected process reads a saved change when it restarts. The open file reads again automatically while it has no changed value, so its values follow the file.

> [!WARNING]
> Selecting another file clears the unsaved edits of the open file.

![The configuration editor with `config/web.toml` open, its keys in text fields, the save control at the top right and the file list on the left](/docs/screenshots/admin-console-settings-configuration.png)

The [Configuration](/docs/backend/configuration.md) page describes how the settings files compose and how a saved value reaches a process.

## Datasets

The **Datasets** panel holds both dataset roles, the retained inventory and the copy, migration and deletion actions. [Dataset roles](/docs/operations/admin-console/dataset-roles.md) describes the roles, the actions and their confirmations.

## Backups

The **Backups** panel lists one row per backup file, with its name, its modification time in UTC to the whole minute and its size. A successful read that finds no file shows **No backup file is listed.**

**Delete** opens the **Delete backup** dialog, which names the exact file. **Cancel**, Escape and a click outside the dialog close it and change nothing. **Confirm** removes the file and reloads the listing. A failed deletion leaves the row and shows the failure in the panel.

## Rebuild

The **Rebuild** panel holds **Rebuild app** and **Rebuild administration console**. The **Website** panel in **Dashboard** reads the same site container. [Setup and preflight](/docs/operations/setup-and-preflight.md#the-two-rebuild-scopes) states what each step runs.

**Rebuild app** asks for confirmation first, with the question **Rebuild the site image and re-create the database, embedding and site containers, then check the site's loopback address?**

A completed rebuild adds the steps it ran, in order, as **Build the site image**, **Re-create the database and embedding containers**, **Re-create the site container** and **Check the site's loopback address**, and a **bind** row with the address it checked. The step list and the bind row appear only in the report of a completed rebuild.

The rebuild holds the checkout reservation for its whole run, so it refuses before any step while a preparation stage or a Working dataset operation holds the checkout.

![The Rebuild app confirmation dialog with the rebuild question above Cancel and Confirm](/docs/screenshots/admin-console-settings-rebuild-dialog.png)

**Rebuild administration console** asks for confirmation first, and the dialog states that it signs all operators out. It builds the console image, and the administration backend then re-creates its own container from a detached one-off. The console returns to the sign-in screen with **The administration console is restarting. Sign in again.**

While either action runs, the panel shows **Running…** and disables both actions. A failed rebuild shows its failure in the panel, and a failed step stops the rebuild at that step. A completed administration rebuild ends every administration session, and a failed administration build starts no re-create and leaves the console signed in.

## Worker provisioning

The **Worker provisioning** panel updates the worker code and reads its prepared resources.

1. Enter the **origin branch**.
2. Select **Worker code update**.

The origin branch input starts empty. **Worker code update** is disabled until a branch is entered, and the panel shows **Enter an origin branch before the code update.** The confirmation reads **Update the worker code on the {branch} branch?** and names the branch. **Cancel**, Escape and a click outside the dialog close it and change nothing.

The update fast-forwards the worker checkout to that branch and installs its locked project environment. It installs no system package, prepares no resource and downloads no model, because the worker's own install command owns its stack. The report shows the code branch, the code revision, whether the server origin differs, and resource readiness as **unknown**, because the update prepares no resource.

**Preflight** compares this checkout's Git origin with the configured origin, reports whether this checkout differs from its origin branch, and reads the worker's code branch and revision, together with the worker's prepared resources. It sends nothing on its own, shows a preflight report from the worker when selected, and holds that report separate from an update report. The panel's marker says **manual**.

[Worker sessions](/docs/operations/worker-sessions.md) describes the worker session that the stages run.

## Feature switches

The **Feature switches** panel holds the three switches that decide which features the site serves.

- The **Inference features** detail reads "Inferred toggle and inferred tags".
- The **Embedding features** detail reads "Recommendations, semantic tier, vector meters".
- The **Prerequisite features** detail reads "Prerequisite graph, Next courses and the Prerequisites covered search filter. Discover appears only while the embedding switch or this switch is on."

The [System boundaries](/docs/architecture/boundaries.md#feature-switches) section states what each switch removes from the app.

Each switch writes its setting when selected. A successful write shows the written position and adds a notice above the panels that names the setting and its state and states that a rebuild or restart applies it to serving. A refused write shows the position the file holds and the failure. A value the file does not report as on or off shows **unknown** in place of the switch.

> [!IMPORTANT]
> A saved switch changes serving only after the site's web server is rebuilt or restarted.

## When a read fails

Each panel shows the failure of its own read. A failed read leaves the last successful report and its marker in place, and the next successful read clears the failure. A panel that has no successful read shows the failure. A failed save, deletion, rebuild or worker action shows its failure in its own panel.

The [Administration console](/docs/operations/admin-console/README.md) describes the sign-in, the header, the confirmation dialog and the read markers.
