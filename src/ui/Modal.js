// game/ui/Modal.js

import {DEPTH} from "../game/constants/Depth.js";
import {DeviceDetection} from "../utils/DeviceDetection.js";

export class Modal extends Phaser.GameObjects.Container {
    constructor(scene, config = {}) {
        super(scene, 0, 0);

        const {
            width = 840,
            height = 640,
            title = 'Modal',
            showCloseButton = true,
            onClose = null
        } = config;

        // Check if mobile
        const isMobile = DeviceDetection.isMobile(scene.game);
        const {width: screenWidth, height: screenHeight} = scene.cameras.main;

        // Adjust modal size for mobile - leave margins
        if (isMobile) {
            this.modalWidth = Math.min(width, screenWidth - 40);
            this.modalHeight = Math.min(height, screenHeight - 120);
        } else {
            this.modalWidth = width;
            this.modalHeight = height;
        }

        this.onCloseCallback = onClose;
        this.isMobile = isMobile;

        // Center position
        this.x = screenWidth / 2;
        this.y = screenHeight / 2;

        this.createOverlay(scene, screenWidth, screenHeight);
        this.createPanel(scene, this.modalWidth, this.modalHeight);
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

        // Click overlay to close (optional)
        // this.overlay.on('pointerdown', () => this.close());

        this.add(this.overlay);
    }

    createPanel(scene, width, height) {
        const graphics = scene.add.graphics();

        graphics.fillStyle(0xffffff, 1);
        graphics.fillRoundedRect(-width / 2, -height / 2, width, height, 20);

        graphics.lineStyle(4, 0x8b4513, 1);
        graphics.strokeRoundedRect(-width / 2, -height / 2, width, height, 20);

        this.add(graphics);
    }

    createHeader(scene, title, showCloseButton) {
        const headerY = -this.modalHeight / 2 + 40;

        // Scale font for mobile
        const titleFontSize = this.isMobile ? '24px' : '32px';

        this.titleText = scene.add.text(0, headerY, title, {
            fontSize: titleFontSize,
            fontFamily: 'Arial Black',
            color: '#8b4513',
            stroke: '#ffffff',
            strokeThickness: 2
        }).setOrigin(0.5);
        this.add(this.titleText);

        if (showCloseButton) {
            const closeBtnSize = this.isMobile ? '28px' : '32px';
            const closeBtnX = this.modalWidth / 2 - (this.isMobile ? 30 : 40);

            const closeBtn = scene.add.text(
                closeBtnX,
                headerY,
                '✖',
                {
                    fontSize: closeBtnSize,
                    color: '#cc0000'
                }
            ).setOrigin(0.5);

            closeBtn.setInteractive({useHandCursor: true});
            closeBtn.on('pointerover', () => closeBtn.setScale(1.2));
            closeBtn.on('pointerout', () => closeBtn.setScale(1));
            closeBtn.on('pointerdown', () => this.close());

            this.add(closeBtn);
        }
    }

    close() {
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

    // Helper to get scaled values
    getScaledValue(desktopValue, mobileMultiplier = 0.7) {
        return this.isMobile ? Math.floor(desktopValue * mobileMultiplier) : desktopValue;
    }
}