// game/ui/Modal.js

import {DEPTH} from "../game/constants/Depth.js";
import {addProxy, markModal} from "../testShadow/TestProxy.js";
import {popLock, pushLock} from "./inputLock.js";

export class Modal extends Phaser.GameObjects.Container {
    constructor(scene, config = {}) {
        super(scene, 0, 0);

        const {
            id = 'modal',              // stable id for the Test Shadow (data-modal, proxy actions)
            width = 840,
            height = 640,
            title = 'Modal',
            showCloseButton = true,
            closeOnBackdrop = true,    // click on the dimmed area outside the panel closes it
            onClose = null
        } = config;

        this.modalId = id;
        this.modalWidth = width;
        this.modalHeight = height;
        this.closeOnBackdrop = closeOnBackdrop;
        this.onCloseCallback = onClose;
        this._closing = false;

        const {width: screenWidth, height: screenHeight} = scene.cameras.main;
        this.x = screenWidth / 2;
        this.y = screenHeight / 2;

        // Logical input lock: while this modal exists, scene actions outside it are refused.
        pushLock(scene, this);
        this._unmark = markModal(scene, id);

        this.createOverlay(scene, screenWidth, screenHeight);
        this.createPanel(scene, width, height);
        this.createHeader(scene, title, showCloseButton);

        // Container for modal content
        this.contentContainer = scene.add.container(0, 40);
        this.add(this.contentContainer);

        this.setDepth(DEPTH.OVERLAY);
        this.setAlpha(0);

        // Entrance animation
        scene.tweens.add({
            targets: this,
            alpha: 1,
            duration: 200,
            ease: 'Power2'
        });
    }

    createOverlay(scene, screenWidth, screenHeight) {
        this.overlay = scene.add.rectangle(
            0, 0,
            screenWidth * 2, screenHeight * 2,
            0x000000,
            0.7
        );
        this.overlay.setOrigin(0.5);
        this.overlay.setInteractive();

        // Click on the backdrop closes the modal (unless disabled)
        this.overlay.on('pointerdown', () => {
            if (this.closeOnBackdrop) this.close();
        });

        this.add(this.overlay);
        this.backdropProxy = addProxy(scene, this.overlay, `${this.modalId}-backdrop`, {type: 'backdrop'});
    }

    createPanel(scene, width, height) {
        const graphics = scene.add.graphics();

        graphics.fillStyle(0xffffff, 1);
        graphics.fillRoundedRect(-width / 2, -height / 2, width, height, 20);

        graphics.lineStyle(4, 0x8b4513, 1);
        graphics.strokeRoundedRect(-width / 2, -height / 2, width, height, 20);

        this.add(graphics);

        // Swallow clicks on empty panel areas. Graphics aren't interactive, so
        // without this a click on blank panel space fell through to the backdrop
        // and closed the modal (losing the player's selection).
        this.panelHit = scene.add.rectangle(0, 0, width, height, 0x000000, 0).setOrigin(0.5);
        this.panelHit.setInteractive();
        this.add(this.panelHit);
        this.panelProxy = addProxy(scene, this.panelHit, `${this.modalId}-panel`, {type: 'panel'});
    }

    createHeader(scene, title, showCloseButton) {
        const headerY = -this.modalHeight / 2 + 40;

        this.titleText = scene.add.text(0, headerY, title, {
            fontSize: '32px',
            fontFamily: 'Arial Black',
            color: '#8b4513',
            stroke: '#ffffff',
            strokeThickness: 2
        }).setOrigin(0.5);
        this.add(this.titleText);

        if (showCloseButton) {
            const closeBtn = scene.add.text(
                this.modalWidth / 2 - 40,
                headerY,
                '✖',
                {
                    fontSize: '32px',
                    color: '#cc0000'
                }
            ).setOrigin(0.5);

            closeBtn.setInteractive({useHandCursor: true});
            closeBtn.on('pointerover', () => closeBtn.setScale(1.2));
            closeBtn.on('pointerout', () => closeBtn.setScale(1));
            closeBtn.on('pointerdown', () => this.close());

            this.add(closeBtn);
            this.closeProxy = addProxy(scene, closeBtn, `${this.modalId}-close`);
        }
    }

    close() {
        if (this._closing) return;
        this._closing = true;

        // Exit animation
        this.scene.tweens.add({
            targets: this,
            alpha: 0,
            duration: 150,
            ease: 'Power2',
            onComplete: () => {
                // Unregister from scene
                if (this.scene.activeModal === this) {
                    this.scene.activeModal = null;
                }

                if (this.onCloseCallback) {
                    this.onCloseCallback();
                }

                this.destroy();
            }
        });
    }

    addContent(gameObject) {
        this.contentContainer.add(gameObject);
    }

    destroy(fromScene) {
        if (this.scene) popLock(this.scene, this);
        this._unmark?.();
        super.destroy(fromScene);
    }
}
