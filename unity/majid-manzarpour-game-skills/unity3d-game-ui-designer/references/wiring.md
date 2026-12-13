# Wiring the interface to the game

The interface shows what the game tells it and sends requests back. It keeps no copy of the game's rules: no score
arithmetic, no "is the player dead" test, no timer of its own.

Contents: the three directions · a binder for the project's own code · the binder for the gameplay scaffold ·
touch controls as input · settings · TextMeshPro · debug UI.

## The three directions

1. **Game → HUD.** The game raises events; a binder calls `HudView`'s setters: `SetHealth(current, max)`,
   `SetScore(value)`, `SetBest(value)`, `SetObjective(text)`, `SetTimer(seconds)`, `SetCombo(value)`,
   `SetCooldown(remaining01)`, `SetMeter(id, value01)`, `ShowPrompt(text)` / `HidePrompt()`,
   `ShowBanner(text, role, seconds)`. Call `ResetAll()` when a run starts, then send the starting values again.
2. **Buttons → game.** The buttons call `ScreenFlow.PressPlay / PressPause / PressResume / PressRetry / PressTitle /
   PressQuit`, which raise `PlayRequested`, `PauseRequested`, `ResumeRequested`, `RetryRequested`, `TitleRequested`,
   `QuitRequested` (C# events, and the UnityEvents `onPlay` … `onQuit` for wiring in the Inspector). The game
   listens and decides.
3. **Game → screens.** When the game's state has really changed, it calls `ScreenFlow.Show(UiScreen.Paused)` and so
   on. Turn `followGame` on so the screens wait for that. With it off the screens change by themselves as soon as a
   button is pressed, which is only right for a game with no flow code yet.

One owner for each shared thing:

- **Time.** If the game's own pause stops time, turn `ScreenFlow.pauseStopsTime` off. If the game has no pause of
  its own, leave it on and ScreenFlow holds `Time.timeScale` at 0 and gives it back.
- **The pause key.** If the game already reads Escape / Start to pause, turn `ScreenFlow.pauseKey` off, or one press
  pauses and resumes in the same frame.
- **Whether a thing shows.** The HUD's Canvas Group belongs to ScreenFlow; do not fade it from elsewhere.

Subscribe in `OnEnable`, unsubscribe in `OnDisable`, and send the current values once in `Start` (an event raised
before the binder subscribed is otherwise never seen). If the game's events are static, they must also be cleared in
a `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]` method, because play tests run
with domain reload off and a static event keeps last run's listeners.

## A binder for the project's own code

When the project has its own game code, find where its state, score and health live (search_files), and write one
small script like the scaffold binder below with those types in place of `GameFlow` and `Health`. If the game raises
no events yet, add them to the game (an `event Action<int> ScoreChanged` raised where the score changes) rather than
polling from the UI's `Update`. Put the binder on the "Game UI" object and assign its fields.

## The binder for the gameplay scaffold

When the project has the scaffold from unity3d-gameplay-systems (`Game.Core.GameFlow`, `Health`, `InputReader`),
write this as `Assets/Scripts/UI/GameUiBinder.cs`, add it to the "Game UI" object, and assign `hud`, `screens`,
`touch` (when there are touch controls) and `playerHealth`. It sets ScreenFlow's three switches itself.

```csharp
using Game.Core;
using Game.UI;
using UnityEngine;

/// <summary>Game.Core ↔ the interface. The only script that knows both.</summary>
public class GameUiBinder : MonoBehaviour, IIntentSource
{
    public HudView hud;
    public ScreenFlow screens;
    public TouchControls touch;      // optional
    public Health playerHealth;      // optional

    [Tooltip("Degrees a second at full tilt of the touch look stick.")]
    public float touchLook = 160f;

    GameFlow game;
    InputReader input;

    void Awake()
    {
        // The game owns the flow, the pause and the pause key; the screens follow it.
        screens.followGame = true;
        screens.pauseStopsTime = false;
        screens.pauseKey = false;
    }

    void OnEnable()
    {
        game = GameFlow.Instance;
        input = InputReader.Instance;
        if (game != null)
        {
            game.StateChanged += OnState;
            game.ScoreChanged += hud.SetScore;
            game.RunStarted += OnRunStarted;
        }
        if (playerHealth != null) playerHealth.Changed += hud.SetHealth;
        if (input != null) input.AddSource(this);

        screens.PlayRequested += OnPlay;
        screens.PauseRequested += OnPause;
        screens.ResumeRequested += OnResume;
        screens.RetryRequested += OnRetry;
        screens.TitleRequested += OnTitle;
    }

    void OnDisable()
    {
        if (game != null)
        {
            game.StateChanged -= OnState;
            game.ScoreChanged -= hud.SetScore;
            game.RunStarted -= OnRunStarted;
        }
        if (playerHealth != null) playerHealth.Changed -= hud.SetHealth;
        if (input != null) input.RemoveSource(this);

        screens.PlayRequested -= OnPlay;
        screens.PauseRequested -= OnPause;
        screens.ResumeRequested -= OnResume;
        screens.RetryRequested -= OnRetry;
        screens.TitleRequested -= OnTitle;
    }

    void Start()
    {
        if (game == null)
        {
            Debug.LogWarning("GameUiBinder: no GameFlow in the scene, so the interface is not wired to a game.");
            return;
        }
        // Whatever happened before this script was listening.
        Show(game.State);
        SendValues();
    }

    void OnPlay() { if (game != null) game.StartRun(); }
    void OnPause() { if (game != null) game.Pause(); }
    void OnResume() { if (game != null) game.Resume(); }
    void OnRetry() { if (game != null) game.Restart(); }
    void OnTitle() { if (game != null) game.ToMenu(); }

    void OnState(GameState from, GameState to) => Show(to);

    void Show(GameState state)
    {
        switch (state)
        {
            case GameState.Menu: screens.ShowTitle(); break;
            case GameState.Playing: screens.ShowPlaying(); break;
            case GameState.Paused: screens.ShowPaused(); break;
            case GameState.Won: screens.ShowWon(); break;
            case GameState.Lost: screens.ShowLost(); break;
        }
    }

    void OnRunStarted()
    {
        hud.ResetAll();
        SendValues();
    }

    void SendValues()
    {
        hud.SetScore(game.Score);
        if (playerHealth != null) hud.SetHealth(playerHealth.Current, playerHealth.max);
    }

    void Update()
    {
        if (game != null && game.State == GameState.Playing) hud.SetTimer(game.RunTime);
    }

    // Touch controls feed the same intent the keyboard and the gamepad feed.
    public void Contribute(ref PlayerIntent intent)
    {
        if (touch == null || !touch.Visible) return;
        intent.Move += touch.Move;
        intent.Look += touch.Look * (touchLook * Time.deltaTime);
        intent.JumpHeld |= touch.Held("Jump");
        intent.FireHeld |= touch.Held("Fire");
        intent.Dash |= touch.Held("Dash");
        intent.Interact |= touch.ConsumePress("Interact");
    }
}
```

Notes on it:

- The scaffold's pause holds time and reads Escape, P and the gamepad's Start itself, which is why the binder turns
  `pauseStopsTime` and `pauseKey` off. The HUD's pause button still works: it calls `PressPause`, which asks the game.
- `InputReader` works out "pressed this frame" for Jump and Fire from the held flags, so the binder sets only
  `JumpHeld` and `FireHeld`. The ids ("Jump", "Fire", "Dash") are the `TouchButton.id` values the builder made; add a
  button with id "Interact" if the game uses it.
- Set `GameFlow.startInMenu` on when there is a Title screen, or the run starts under it.
- Delete the `SetTimer` line when the game has no clock, and remove the timer from the HUD with it.

## Touch controls as input (any project)

`TouchControls` gives the same three things whatever the game's input code looks like: `Move` (a Vector2, length at
most 1), `Held(id)` and `ConsumePress(id)` (true once for each press, never missed between frames). Add them where
the game already combines its devices, so there is one path from intent to movement:

```csharp
Vector2 move = keyboardOrStickMove;          // what the game reads now
if (touch != null && touch.Visible) move += touch.Move;
move = Vector2.ClampMagnitude(move, 1f);

bool jump = jumpKeyPressed || (touch != null && touch.ConsumePress("Jump"));
bool fireHeld = fireKeyHeld || (touch != null && touch.Held("Fire"));
```

Read `ConsumePress` from `Update`, or from `FixedUpdate` if that is where the game acts on it; it stays true until it
is read once. Do not give the touch controls a movement script of their own.

## Settings

`SettingsPanel` saves its values in PlayerPrefs and raises them at start and on every change. Master volume is
applied for you (`AudioListener.volume`). For separate music and effects levels with an Audio Mixer, expose two
parameters on the mixer and listen:

```csharp
settings.onMusic.AddListener(v => mixer.SetFloat("MusicVolume", v > 0.0001f ? Mathf.Log10(v) * 20f : -80f));
settings.onEffects.AddListener(v => mixer.SetFloat("EffectsVolume", v > 0.0001f ? Mathf.Log10(v) * 20f : -80f));
```

`onScreenShake` goes to whatever shakes the camera; `onReduceFlashing` is already wired to
`HudView.SetReduceFlashing` by the builder, and any full-screen flash the game adds should listen to it too.

## TextMeshPro

Every label is a `Label`, an alias set at the top of `HudView`, `TextFit`, `UiLayoutTest` and `GameUiBuilder`:
`UnityEngine.UI.Text` as shipped, `TMPro.TMP_Text` once the line `// #define GAME_UI_TMP` above it is uncommented.
Uncomment it in all four files together, before running the builder (it decides which component the builder adds).
TextMeshPro needs its essential resources in the project (Window ▸ TextMeshPro ▸ Import TMP Essential Resources,
which only the user can click); without them stay on the built-in text. To move an interface that is already built,
switch the define, delete "Game UI" and build it again, then redo the styling: the two label components do not
convert.

## Debug UI

Keep debug readouts off the player's Canvas: their own object, created only in the Editor or a Development build
(`Debug.isDebugBuild`), toggled by a key. The debug overlay in unity3d-debug-profiler is made that way. Nothing the
player needs may live there, and nothing from there may ship visible.

## While the layout test runs

`UiLayoutTest` opens the screens itself with `ScreenFlow.Show`, with the game still running underneath. If the run
can end in those seconds (the player dies), the binder switches the screen under the test and checks fail for the
wrong reason: run it where the run cannot end, or disable the binder for that run. When the game owns the pause
(`pauseStopsTime` off) the test checks the pause screen's layout and focus only; that pausing really stops the game
is the game's own test to make.
