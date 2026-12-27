import Phaser from 'phaser';

import {GameScene} from './scenes/GameScene.js';
import {Preloader} from "./scenes/Preloader.js";
import {Boot} from "./scenes/Boot.js";
import {MenuScene} from "./scenes/MenuScene.js";
import {TEST_MODE} from './testMode.js';

const config = {
    type: Phaser.AUTO,
    parent: 'app',
    width: 1024,
    height: 768,
    pixelArt: false,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Test Shadow proxies are DOM elements; Phaser only creates the DOM layer on request.
    // TEST_MODE is false in production builds, so shipped builds get no DOM container.
    dom: {createContainer: TEST_MODE},
    physics: {
        default: 'arcade',
        arcade: {debug: false, gravity: {y: 0}},
    },
    scene: [Boot, Preloader, MenuScene, GameScene],
};

export default new Phaser.Game(config);
