package kr.ikahive.collab;

/**
 * Physical orientation policy for user-requested landscape/portrait fullscreen.
 * Ported from the verified IKAHIVE Android player so the collab shell behaves the
 * same: it never bounces back before a real orientation is seen, and the activity
 * owns the stable-angle debounce and every system UI state change.
 */
public final class FullscreenRotationPolicy {
    public static final int AMBIGUOUS = 0;
    public static final int LANDSCAPE = 1;
    public static final int PORTRAIT = 2;

    private FullscreenRotationPolicy() {}

    private static int distance(int a, int b) {
        int d = Math.abs(a - b);
        return Math.min(d, 360 - d);
    }

    public static int band(int angle) {
        if (angle < 0 || angle >= 360) return AMBIGUOUS;
        if (distance(angle, 90) <= 32 || distance(angle, 270) <= 32) return LANDSCAPE;
        if (distance(angle, 0) <= 32 || distance(angle, 180) <= 32) return PORTRAIT;
        return AMBIGUOUS;
    }

    /** Incoming sensor coordinates follow the phone's natural portrait axes. */
    public static int gravityBand(float x, float y, float z) {
        if (!Float.isFinite(x) || !Float.isFinite(y) || !Float.isFinite(z)) return AMBIGUOUS;
        float ax = Math.abs(x), ay = Math.abs(y);
        if (Math.abs(z) > 7.5f || Math.hypot(ax, ay) < 5) return AMBIGUOUS;
        if (ax > 4.5f && ax > ay * 1.25f) return LANDSCAPE;
        if (ay > 4.5f && ay > ax * 1.25f) return PORTRAIT;
        return AMBIGUOUS;
    }

    public static boolean shouldExit(boolean landscapeSeen, int band) {
        return landscapeSeen && band == PORTRAIT;
    }

    /**
     * Orientation the user asked for by holding the device sideways while the player is
     * locked to the other band. Automatic modes keep their exit rule and never select.
     */
    public static int selection(boolean portraitLock, boolean autoLandscape, int band) {
        if (autoLandscape) return AMBIGUOUS;
        if (band != LANDSCAPE && band != PORTRAIT) return AMBIGUOUS;
        if (portraitLock == (band == PORTRAIT)) return AMBIGUOUS;
        return band;
    }
}
