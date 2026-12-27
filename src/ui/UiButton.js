// game/ui/UiButton.js
import {addProxy} from '../testShadow/TestProxy.js';
import {isBlocked} from './inputLock.js';

export class UiButton extends Phaser.GameObjects.Container {
    constructor(scene, x, y, cfg) {
        super(scene, x, y);

        const {
            color = 'yellow',     // Button color
            size = 'm',           // Button size: 'xs', 's', 'm', 'l'
            text = '',            // Text label
            icon = null,          // Icon sprite key (e.g., 'icon_dice')
            iconScale = 1,        // Icon scaling
            textStyle = {},
            action = null,        // Stable id for the Test Shadow proxy (tests select on this, not on the label)
            onClick
        } = cfg;

        // Build the sprite key
        const spriteKey = `btn_${color}_${size}`;

        // Background sprite
        this.bg = scene.add.sprite(0, 0, spriteKey);
        this.bg.setOrigin(0.5);

        this.children = [this.bg];

        // Add icon if provided (dominant, centered-top)
        if (icon) {
            this.icon = scene.add.sprite(0, -15, icon);
            this.icon.setOrigin(0.5);
            this.icon.setScale(iconScale);
            this.children.push(this.icon);
        }

        // Add text label (smaller, below icon)
        if (text) {
            const yOffset = icon ? 20 : 0; // Move down if there's an icon

            this.label = scene.add.text(0, yOffset, text, {
                fontFamily: 'Nunito',
                fontSize: icon ? '18px' : '24px', // Smaller if there's icon
                fontWeight: '700',
                color: '#ffffff',
                align: 'center',
                stroke: '#000000',
                strokeThickness: 3,
                ...textStyle
            }).setOrigin(0.5);

            this.children.push(this.label);
        }

        this.add(this.children);

        // Container size
        this.setSize(this.bg.width, this.bg.height);

        // HIT AREA: a Container's hit rectangle is measured from the TOP-LEFT of
        // its size box (Phaser applies displayOrigin = size / 2 before testing),
        // NOT from the container's centre. The old rectangle
        //   (-w/2, -h/2, w, h)
        // was therefore shifted by half the button's size, which left only the
        // top-left quarter of every button clickable.
        this.setInteractive(
            new Phaser.Geom.Rectangle(0, 0, this.bg.width, this.bg.height),
            Phaser.Geom.Rectangle.Contains
        );
        this.input.cursor = 'pointer';

        this.enabled = true;
        this.baseScale = 1;
        this._armed = false;
        this._presses = 0;

        if (action) {
            this.proxy = addProxy(scene, this, action, {visual: this.bg, label: text, state: {presses: 0}});
        }

        this._bindInput(scene, onClick);
    }

    _bindInput(scene, onClick) {
        const down = {sx: 1.02, sy: 0.94, yOff: 2};
        const over = {sx: 1.05, sy: 1.05};
        this._pressedOff = 0;

        this.on('pointerover', () => {
            if (!this.enabled) return;
            scene.tweens.add({
                targets: this,
                scaleX: this.baseScale * over.sx,
                scaleY: this.baseScale * over.sy,
                duration: 90
            });
        });

        this.on('pointerout', () => {
            // Leaving the button cancels the press: a click is press AND release on the same button.
            this._armed = false;
            this.y -= this._pressedOff;
            this._pressedOff = 0;
            scene.tweens.add({
                targets: this,
                scaleX: this.baseScale,
                scaleY: this.baseScale,
                duration: 90
            });
        });

        this.on('pointerdown', () => {
            if (!this.enabled) return;
            this._armed = true;
            this.y += down.yOff;
            this._pressedOff = down.yOff;
            scene.tweens.add({
                targets: this,
                scaleX: this.baseScale * down.sx,
                scaleY: this.baseScale * down.sy,
                duration: 60
            });
        });

        this.on('pointerup', () => {
            // Only a release that follows a press on THIS button is a click.
            // Previously any pointerup landing here fired onClick, e.g. after a
            // press that started on a modal overlay.
            const armed = this._armed;
            this._armed = false;
            if (!this.enabled || !armed) return;

            this.y -= this._pressedOff;
            this._pressedOff = 0;
            this.proxy?.set({presses: ++this._presses}); // proxy is a no-op outside ?testMode (node === null)

            scene.tweens.add({
                targets: this,
                scaleX: this.baseScale * over.sx,
                scaleY: this.baseScale * over.sy,
                duration: 80,
                onComplete: () => this._fire(scene, onClick)
            });
        });
    }

    /**
     * The click is delivered ~80ms after release (after the squash tween), so the
     * world may have changed in between — a modal may have opened, or this
     * button may have been destroyed. Re-check before acting.
     */
    _fire(scene, onClick) {
        if (!this.active || !this.enabled) return;
        if (isBlocked(scene, this)) return;
        onClick && onClick();
    }

    setEnabled(flag) {
        this.enabled = !!flag;
        this.alpha = this.enabled ? 1 : 0.55;
        return this;
    }

    setHighlighted(flag) {
        this.highlighted = !!flag;

        if (this.highlighted) {
            // Add a colored border/glow effect
            if (this.bg) {
                this.bg.setTint(0xffff99); // Light yellow tint
            }
        } else {
            // Remove tint
            if (this.bg) {
                this.bg.clearTint();
            }
        }

        return this;
    }

    setText(newText) {
        if (this.label) {
            this.label.setText(newText);
        }
        return this;
    }
}
