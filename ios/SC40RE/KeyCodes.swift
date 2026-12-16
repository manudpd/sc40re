import GameController

// GCKeyCode -> nombre de KeyboardEvent.code del DOM, para que JS trate igual web y app
enum KeyCodes {
    static func dom(_ key: GCKeyCode) -> String {
        table[key] ?? "GC\(key.rawValue)"
    }

    private static let table: [GCKeyCode: String] = [
        .keyA: "KeyA", .keyB: "KeyB", .keyC: "KeyC", .keyD: "KeyD", .keyE: "KeyE", .keyF: "KeyF",
        .keyG: "KeyG", .keyH: "KeyH", .keyI: "KeyI", .keyJ: "KeyJ", .keyK: "KeyK", .keyL: "KeyL",
        .keyM: "KeyM", .keyN: "KeyN", .keyO: "KeyO", .keyP: "KeyP", .keyQ: "KeyQ", .keyR: "KeyR",
        .keyS: "KeyS", .keyT: "KeyT", .keyU: "KeyU", .keyV: "KeyV", .keyW: "KeyW", .keyX: "KeyX",
        .keyY: "KeyY", .keyZ: "KeyZ",
        .one: "Digit1", .two: "Digit2", .three: "Digit3", .four: "Digit4", .five: "Digit5",
        .six: "Digit6", .seven: "Digit7", .eight: "Digit8", .nine: "Digit9", .zero: "Digit0",
        .returnOrEnter: "Enter", .escape: "Escape", .deleteOrBackspace: "Backspace", .tab: "Tab", .spacebar: "Space",
        .upArrow: "ArrowUp", .downArrow: "ArrowDown", .leftArrow: "ArrowLeft", .rightArrow: "ArrowRight",
        .pageUp: "PageUp", .pageDown: "PageDown", .home: "Home", .end: "End", .insert: "Insert", .deleteForward: "Delete",
        .F1: "F1", .F2: "F2", .F3: "F3", .F4: "F4", .F5: "F5", .F6: "F6",
        .F7: "F7", .F8: "F8", .F9: "F9", .F10: "F10", .F11: "F11", .F12: "F12",
        .hyphen: "Minus", .equalSign: "Equal", .openBracket: "BracketLeft", .closeBracket: "BracketRight",
        .backslash: "Backslash", .semicolon: "Semicolon", .quote: "Quote", .graveAccentAndTilde: "Backquote",
        .comma: "Comma", .period: "Period", .slash: "Slash", .capsLock: "CapsLock",
        .leftShift: "ShiftLeft", .rightShift: "ShiftRight", .leftControl: "ControlLeft", .rightControl: "ControlRight",
        .leftAlt: "AltLeft", .rightAlt: "AltRight", .leftGUI: "MetaLeft", .rightGUI: "MetaRight",
        .keypad0: "Numpad0", .keypad1: "Numpad1", .keypad2: "Numpad2", .keypad3: "Numpad3", .keypad4: "Numpad4",
        .keypad5: "Numpad5", .keypad6: "Numpad6", .keypad7: "Numpad7", .keypad8: "Numpad8", .keypad9: "Numpad9",
        .keypadEnter: "NumpadEnter", .keypadPlus: "NumpadAdd", .keypadHyphen: "NumpadSubtract",
        .keypadAsterisk: "NumpadMultiply", .keypadSlash: "NumpadDivide", .keypadPeriod: "NumpadDecimal",
    ]
}
