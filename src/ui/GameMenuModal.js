// game/ui/GameMenuModal.js
import {Modal} from "./Modal.js";
import {UiButton} from "./UiButton.js";
import {t} from "../utils/i18n.js";
import {logger} from "../utils/Logger.js";

export class GameMenuModal extends Modal {
    constructor(scene) {
        super(scene, {
            id: 'menu',
            width: 500,
            height: 400,
            title: t('game_menu_title') || 'Game Menu',
            showCloseButton: true,
            onClose: () => logger.log('[GameMenuModal] Closed')
        });

        this.createMenuOptions();
    }

    createMenuOptions() {
        const y = -100;
        const spacing = 100;

        // Music Toggle Button
        this.musicBtn = new UiButton(this.scene, 0, y, {
            color: 'violet',
            size: 'l',
            icon: 'icon_settings',
            iconScale: 0.10,
            text: this.getMusicButtonText(),
            textStyle: {fontSize: '20px'},
            action: 'menu-music',
            onClick: () => this.toggleMusic()
        });
        this.scene.add.existing(this.musicBtn);
        this.addContent(this.musicBtn);

        // Return to Main Menu Button
        const mainMenuBtn = new UiButton(this.scene, 0, y + spacing, {
            color: 'orange',
            size: 'l',
            text: t('game_return_to_menu') || 'Return to Main Menu',
            textStyle: {fontSize: '20px'},
            action: 'menu-main-menu',
            onClick: () => this.returnToMainMenu()
        });
        this.scene.add.existing(mainMenuBtn);
        this.addContent(mainMenuBtn);

        // Resume Game Button
        const resumeBtn = new UiButton(this.scene, 0, y + spacing * 2, {
            color: 'green',
            size: 'l',
            text: t('game_resume') || 'Resume Game',
            textStyle: {fontSize: '20px'},
            action: 'menu-resume',
            onClick: () => this.close()
        });
        this.scene.add.existing(resumeBtn);
        this.addContent(resumeBtn);
    }

    getMusicButtonText() {
        const musicEnabled = this.scene.registry.get('musicEnabled') ?? true;
        return musicEnabled
            ? (t('game_music_on') || 'Music: ON')
            : (t('game_music_off') || 'Music: OFF');
    }

    toggleMusic() {
        const currentState = this.scene.registry.get('musicEnabled') ?? true;
        const newState = !currentState;

        this.scene.registry.set('musicEnabled', newState);

        // Update button text
        this.musicBtn.setText(this.getMusicButtonText());

        if (this.scene.sound && this.scene.sound.get('bgMusic')) {
            if (newState) {
                this.scene.sound.get('bgMusic').play();
            } else {
                this.scene.sound.get('bgMusic').pause();
            }
        }

        logger.log('[GameMenuModal] Music toggled:', newState);
    }

    returnToMainMenu() {
        logger.log('[GameMenuModal] Returning to main menu');

        const confirmed = confirm(
            t('game_confirm_quit') || 'Are you sure you want to quit? Current game progress will be lost.'
        );

        if (confirmed) {
            const scene = this.scene;

            this.close();

            scene.time.delayedCall(200, () => {
                // Stop any music
                if (scene.sound) {
                    scene.sound.stopAll();
                }

                scene.scene.stop('GameScene');

                scene.scene.start('MenuScene');
            });
        }
    }
}
