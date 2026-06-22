export type InputAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'attack'
  | 'magic'
  | 'inventory'
  | 'interact'
  | 'pause';

export type MovementVector = {
  x: number;
  y: number;
};

const KEY_BINDINGS: Readonly<Record<string, readonly InputAction[]>> = {
  KeyW: ['moveUp'],
  ArrowUp: ['moveUp'],
  KeyS: ['moveDown'],
  ArrowDown: ['moveDown'],
  KeyA: ['moveLeft'],
  ArrowLeft: ['moveLeft'],
  KeyD: ['moveRight'],
  ArrowRight: ['moveRight'],
  KeyZ: ['attack'],
  Space: ['attack'],
  KeyX: ['magic'],
  KeyI: ['inventory'],
  KeyE: ['interact'],
  Escape: ['pause'],
};

const GAMEPAD_BUTTONS: Readonly<Record<number, InputAction>> = {
  0: 'attack',
  1: 'magic',
  9: 'pause',
};

const STICK_THRESHOLD = 0.25;

class InputManagerSingleton {
  private readonly keyboardDown = new Set<InputAction>();
  private readonly pendingKeyboardPressed = new Set<InputAction>();
  private readonly down = new Set<InputAction>();
  private readonly pressed = new Set<InputAction>();

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clear);
  }

  update(): void {
    const nextDown = new Set<InputAction>(this.keyboardDown);

    for (const action of this.pollGamepad()) {
      nextDown.add(action);
    }

    this.pressed.clear();

    for (const action of nextDown) {
      if (!this.down.has(action) || this.pendingKeyboardPressed.has(action)) {
        this.pressed.add(action);
      }
    }

    this.down.clear();

    for (const action of nextDown) {
      this.down.add(action);
    }

    this.pendingKeyboardPressed.clear();
  }

  isDown(action: InputAction): boolean {
    return this.down.has(action);
  }

  justPressed(action: InputAction): boolean {
    return this.pressed.has(action);
  }

  getMovementVector(): MovementVector {
    const x = Number(this.isDown('moveRight')) - Number(this.isDown('moveLeft'));
    const y = Number(this.isDown('moveDown')) - Number(this.isDown('moveUp'));

    if (x === 0 && y === 0) {
      return { x: 0, y: 0 };
    }

    if (x !== 0 && y !== 0) {
      const diagonal = Math.SQRT1_2;

      return { x: x * diagonal, y: y * diagonal };
    }

    return { x, y };
  }

  destroy(): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clear);
    this.clear();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const actions = KEY_BINDINGS[event.code];

    if (!actions) {
      return;
    }

    if (event.code === 'Space' || event.code.startsWith('Arrow')) {
      event.preventDefault();
    }

    if (event.repeat) {
      return;
    }

    for (const action of actions) {
      if (!this.keyboardDown.has(action)) {
        this.pendingKeyboardPressed.add(action);
      }

      this.keyboardDown.add(action);
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    const actions = KEY_BINDINGS[event.code];

    if (!actions) {
      return;
    }

    for (const action of actions) {
      this.keyboardDown.delete(action);
      this.pendingKeyboardPressed.delete(action);
    }
  };

  private readonly clear = (): void => {
    this.keyboardDown.clear();
    this.pendingKeyboardPressed.clear();
    this.down.clear();
    this.pressed.clear();
  };

  private pollGamepad(): Set<InputAction> {
    const actions = new Set<InputAction>();

    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return actions;
    }

    for (const gamepad of navigator.getGamepads()) {
      if (!gamepad) {
        continue;
      }

      const axisX = gamepad.axes[0] ?? 0;
      const axisY = gamepad.axes[1] ?? 0;

      if (axisX <= -STICK_THRESHOLD) {
        actions.add('moveLeft');
      } else if (axisX >= STICK_THRESHOLD) {
        actions.add('moveRight');
      }

      if (axisY <= -STICK_THRESHOLD) {
        actions.add('moveUp');
      } else if (axisY >= STICK_THRESHOLD) {
        actions.add('moveDown');
      }

      for (const [buttonIndex, action] of Object.entries(GAMEPAD_BUTTONS)) {
        if (gamepad.buttons[Number(buttonIndex)]?.pressed) {
          actions.add(action);
        }
      }
    }

    return actions;
  }
}

export const InputManager = new InputManagerSingleton();
