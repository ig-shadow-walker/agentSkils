Copy this folder to <platform>/<your-skill-name>/ (for example unity/inventory-system/), fill in skill.json, and
write the playbook here.

The agent reads this file before the job and follows it, step by step. Write it the way you would brief a strong
developer who has never seen this project:

1. WHAT TO LOOK AT FIRST
- What to inspect in the project before changing anything (input system, render pipeline, existing scripts).

2. WHAT TO BUILD
- The scripts, prefabs and assets, where they go, and the choices that matter.
- Point to the other files in this folder when they help: "use templates/Example.cs.txt as the starting point".

3. HOW TO CHECK IT WORKS
- What to test (play_test, the console, capture_view) and what "done" looks like.

4. WHAT TO TELL THE USER
- What was made, how to use it, and what to tune.

Other files in this folder go along with the skill. Only plain text: .md .txt .json .yaml .yml. Put code in as
.txt (templates/Example.cs.txt): the game engine never compiles a skill's files; the agent writes real scripts
from them.
