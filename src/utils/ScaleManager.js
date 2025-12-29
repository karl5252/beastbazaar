// game/utils/ScaleManager.js
import {DeviceDetection} from './DeviceDetection.js';

export class ScaleManager {
    constructor(scene) {
        this.scene = scene;
        this.baseWidth = 1920;
        this.baseHeight = 1080;
        this.update();
    }

    update() {
        const {width, height} = this.scene.cameras.main;

        this.width = width;
        this.height = height;
        this.isPortrait = height > width;

        // Use DeviceDetection instead of simple width check
        this.deviceType = DeviceDetection.getDeviceType(this.scene.game);
        this.isMobile = this.deviceType === 'mobile';
        this.isDesktop = this.deviceType === 'desktop';
        this.isTablet = !this.isMobile && (width >= 768 && width < 1024);

        // Calculate scale factors
        this.scaleX = width / this.baseWidth;
        this.scaleY = height / this.baseHeight;
        this.scale = Math.min(this.scaleX, this.scaleY);

        // UI scale (minimum 0.5, maximum 1.5)
        this.uiScale = Phaser.Math.Clamp(this.scale, 0.5, 1.5);

        // Font scale - more aggressive on mobile
        this.fontScale = this.isMobile ? 0.65 : this.isTablet ? 0.85 : 1;

        // Touch-friendly spacing
        this.minTouchSize = this.isMobile ? 60 : 44;
    }

    // Helper methods
    scaleFont(baseSize) {
        return Math.floor(baseSize * this.fontScale);
    }

    scaleUI(baseValue) {
        return Math.floor(baseValue * this.uiScale);
    }

    // Responsive positioning
    centerX() {
        return this.width / 2;
    }

    centerY() {
        return this.height / 2;
    }

    // Safe area (avoid notches/rounded corners on mobile)
    safeLeft() {
        return this.isMobile ? 20 : 40;
    }

    safeRight() {
        return this.width - (this.isMobile ? 20 : 40);
    }

    safeTop() {
        return this.isMobile ? 60 : 80;
    }

    safeBottom() {
        return this.height - (this.isMobile ? 60 : 80);
    }

    // Touch target size helper
    ensureTouchable(size) {
        return Math.max(size, this.minTouchSize);
    }
}