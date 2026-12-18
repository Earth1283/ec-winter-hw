# English C winter homework

For school hosting, follow the [production deployment and backup guide](DEPLOYMENT.md). Production requires sign-in and a local HTTPS proxy. The development preview on port 9004 includes signed-out sample accounts and temporary data.

## Accounts

On first launch the preview server creates a SQLite database in WAL mode at `private/english.sqlite` and writes the one-time activation credentials for the lead teacher to `private/lead-activation.txt`. Open `/#activate`, enter the credentials, and choose a password. Activation deletes the file. Codes expire after 14 days. The private directory is excluded from Git. Back up with SQLite’s backup command while the service is running.

Use sample data on the HTTP preview. Production uses a separate database under `private/production` by default. The example systemd service sets `EC_PRIVATE=/var/lib/english-c`. Run `npm run backup` with the production state directory to take a verified snapshot.

The lead teacher creates teacher accounts in Students. Grant groups such as `S 3, S+ 2, Homeroom 301`. A whole level such as `S+` grants access to every section of that level. Teachers can import students in their groups and reset their passwords. Distribute activation slips privately. Use the optional teaching section when importing a homeroom list to assign both fields. Confirming a name match creates a separate account. No records are merged.

Practice progress, bookmarks, session history, accounts and assigned goals persist. Sessions expire after seven days. Appearance, reading preferences and default session size are saved on the current browser. Back and Forward restore the current view. Previous practice problems open as read-only reviews.

## Assigning goals

Open Set goal and search Class, Level or Student name. Class includes homerooms and teaching sections. The picker combines selections into a unique set of students at assignment time. Expand the count to review names. A new assignment replaces the previous goal after confirmation. Progress counts unique answers from assignment through the due date. Days start at midnight UTC and weeks start on Monday.

With the search field focused, Alt+1, Alt+2 and Alt+3 switch filters. Use the arrow keys to move, Enter to select, Escape to close the results and Backspace with an empty query to remove the last selection. Ctrl+Enter or Command+Enter assigns the goal.

## Run

Use Node 24 or newer and run `npm ci`. If the local archive is missing, run `npm run bundle` to filter the original SAT archive or `npm run bundle -- /path/to/questions.jsonl`. The resulting `data/english.jsonl` contains answers and must stay outside the public web directory. Git ignores it.

Run `npm run dev` to build and serve on 0.0.0.0 port 9004. Use `/#teacher` for the teacher preview. Run `npm run build` to refresh the served assets after frontend edits.

Install OpenSSL and run `npx playwright install chromium` followed by `npm test`. Set `CHROMIUM` to an existing Chromium executable to reuse it. Tests build the client and start isolated servers on temporary loopback ports with disposable databases.

## Adaptive practice

Students choose 20, 40 or 60 questions. Each first answer earns one unit of homework credit and updates the server-side estimate. Bookmarks, reviews and retries do not add observations. The signed-out demo starts from 80 simulated responses. Signed-in students start with their own response history. The custom question editor currently previews imports. The [teacher formatting instructions](src/question-format.md) describe the accepted input.

The [Rasch model](https://www.rasch.org/memo42.htm) in [irt.js](irt.js) uses `P(correct | θ,b) = 1 / (1 + exp(b − θ))`. The bank supplies seven ordinal bands. The provisional conversion is `b = 0.7 × (band − 4) − 1`. These values are local practice estimates. They have no validated correspondence to SAT or MAP scores.

- The server combines a normal prior with up to 60 recent first responses, including the current session. The initial prior mean is −1 for S, 0 for S+ or unassigned, and +1 for H. The standard deviation is 1. The mean moves linearly toward zero over the first 20 answers. Identical response histories then give identical estimates across levels.
- Numerical integration gives the posterior mean, posterior standard deviation and predicted success probability for each band. The selector samples between adjacent available bands around a 70% predicted success target. If the target is unreachable, it chooses the closest available band. Within the chosen band the selector favors skills seen less often over the last ten questions. Previously answered items remain excluded across the entire history.
- Signed-in teachers can expand **Adaptive practice estimates** on the Overview page for students they can access. The estimate and its uncertainty are in logits. The uncertainty reflects the model assumptions and excludes uncertainty in the provisional item difficulties. Students receive neither those estimates nor item parameters or their level.
- First responses are retained in SQLite by question ID, answer, correctness and timestamp. The server derives the estimate from those records. Item parameters remain fixed until calibration. When enough responses accumulate, compare observed outcomes with predictions made from earlier answers, check skill and item coverage, and validate any revised mapping on held-out students before deploying it.

## Practice review and optional exercises

The signed-in teacher overview highlights 19 or 20 correct answers out of a rolling 20 in one session. It distinguishes high accuracy alone from at least 15 responses in under three seconds each. Times are measured from server issuance to first accepted submission and include network delays. A flag is a prompt for human review. It cannot establish automation. The latest flag is private to authorized teachers, who can mark it reviewed. Overlapping windows are suppressed for 20 answers unless a rapid pattern emerges.

The first qualifying accuracy window in a session unlocks one ungraded bonus for any student, regardless of speed. The bonus never contributes to English progress, answer history or adaptive scoring. Timing flags are independent of the bonus. Qualifying sessions alternate between examiner assignments and math, starting with an examiner assignment. The teacher previews at `/#teacher/role-reversal` and `/#teacher/calculus` also work in the signed-out demo. Both are available under Questions.

When the server records the qualifying answer it starts a 45-second pause before students can dismiss the bonus or advance, including to a session summary. A local countdown shows the time left. Saving, reloading, switching devices or restarting the server preserves the deadline for signed-in students. The English answer receives credit immediately. Attempting the bonus is optional, including with Data Saver enabled. Teacher previews have no wait.

An examiner assignment is a fictional Shakespeare response. Readers can switch between handwritten and typed text, award 0–3 marks on each of four criteria, and compare their assessment with a sample second reading. Marks remain local and are discarded on exit. No student records or teacher permissions are involved. Data Saver makes the exercise opt-in and skips the handwriting font.

The server generates 2,100 math questions from 21 templates. Of these, 1,200 cover derivatives, integrals, limits, quadratics, linear equations, systems and triangle similarity. The remaining 900 use scenes from Romeo and Juliet to explore [linear algebra](/#teacher/calculus/linear-algebra), [complex numbers](/#teacher/calculus/complex-numbers) and [optimization](/#teacher/calculus/optimization). The browser loads one question, KaTeX and its stylesheet when the bonus or preview opens. With Data Saver active the student must opt in before those downloads. Use `node check-bonus.mjs` to verify all variants and review thresholds.

## Show your work

Every math question can open a lazy-loaded drawing workspace. The paper stays in memory while the current question is mounted. Closing and reopening the workspace preserves the work. Switching problems, navigating away or reloading discards it. Export the visible sheet as a PNG to keep a copy. Drawings never leave the browser through the app.

Choose Ink and paper for color, thickness, snap to grid, Pencil-only input and blank, ruled, dotted, grid or coordinate paper. Touch and pen use Pointer Events. Supported pens vary line width with pressure. With Pencil only enabled, a finger pans without drawing. Pinch with two fingers to pan and zoom. The paper origin stays centered when the workspace resizes.

Choose Geometry tools to construct, label and measure. Follow the tool hint at the bottom. Tap vertices or drag between two points. The ruler uses one unit per grid square, and the protractor reports the smaller angle in degrees. Eraser removes whole strokes. Move drags a complete object. Undo and redo support Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z.

## Slow connections

**Settings → Data Saver** uses device fonts and skips decorative images. Auto enables it for browser data-saving signals or 2G connections. Ordinary mode serves responsive WebP images. Fingerprinted assets have immutable caching, and eligible responses are compressed. Account APIs use no-store.

The browser sends a revision token with each practice action. Matching revisions receive just the affected data. A stale revision receives a fresh snapshot without applying the request again. Refresh or retry after a lost connection. Checking and advancing questions still require connectivity.

## Illustration

Generated with the built-in image tool and converted to [study.webp](public/study.webp). Prompt follows.

Wide landscape 2.2:1 editorial illustration to occupy the right side of a school dashboard banner. Full bleed beautiful hand-painted gouache and colored pencil storybook illustration, warm and inviting, contemporary Japanese stationery aesthetic, simplified confident shapes, delicate visible pigment and grain. On a warm oak study desk in foreground: a large open cream lined notebook with a dark blue fountain pen resting diagonally on its pages near center, little stack of colorful thick navy, sage and orange hardcover books to its right, a steaming terracotta orange mug and a forest green anglepoise desk lamp at far right arching over the books. Beyond the desk, a panoramic view of pale blue snowy mountain ridges, a small warm cabin and layered blue pine trees with light snowfall and powder-blue sky. The study desk is the main focus. No people, no legible writing, no typography, no logos, no borders, no UI. Asymmetric composition, keep all study objects inside the RIGHT 70 percent of the picture, desk fades out towards the left. Left quarter is misty empty pale powder blue with faint distant mountain silhouettes fading into solid pale powder blue on left edge to blend into a background. Full bleed right edge. Keep objects fully in frame vertically.
