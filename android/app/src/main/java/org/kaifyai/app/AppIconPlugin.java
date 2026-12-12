package org.kaifyai.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Switches the launcher icon between the classic icon and the alternates sold
 * in the market. Each icon is an activity-alias (.Icon<Name>) in the manifest;
 * exactly one of them is enabled.
 *
 * Turning off the alias the app was opened from can close the app on some
 * launchers, so the choice is saved and applied when the app goes to the
 * background. Until then getCurrent already reports the new choice.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {
    private static final String TAG = "AppIconPlugin";
    private static final String PREFS = "kaify_app_icon";
    private static final String KEY_PENDING = "pending";
    private static final String ALIAS_PREFIX = "org.kaifyai.app.Icon";
    static final String[] IDS = { "classic", "kai", "alex", "maya", "leo", "night", "gold" };

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject result = new JSObject();
        result.put("value", true);
        call.resolve(result);
    }

    @PluginMethod
    public void getCurrent(PluginCall call) {
        JSObject result = new JSObject();
        result.put("value", desiredId(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String id = call.getString("name");
        if (!isKnown(id)) {
            call.reject("Unknown icon");
            return;
        }
        prefs(getContext()).edit().putString(KEY_PENDING, id).apply();
        JSObject result = new JSObject();
        result.put("value", id);
        result.put("pending", !id.equals(enabledId(getContext())));
        call.resolve(result);
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        applyPending(getContext());
    }

    /** Enables the chosen alias and disables every other one. */
    static void applyPending(Context context) {
        if (context == null) return;
        SharedPreferences prefs = prefs(context);
        String target = prefs.getString(KEY_PENDING, null);
        if (!isKnown(target)) return;
        try {
            if (!target.equals(enabledId(context))) {
                PackageManager pm = context.getPackageManager();
                pm.setComponentEnabledSetting(
                    component(context, target),
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                );
                for (String id : IDS) {
                    if (id.equals(target)) continue;
                    pm.setComponentEnabledSetting(
                        component(context, id),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                }
            }
            prefs.edit().remove(KEY_PENDING).apply();
        } catch (RuntimeException error) {
            Log.w(TAG, "Could not change the app icon", error);
        }
    }

    private static String desiredId(Context context) {
        String pending = prefs(context).getString(KEY_PENDING, null);
        return isKnown(pending) ? pending : enabledId(context);
    }

    /** The alias that is on now; the classic one unless another was turned on. */
    private static String enabledId(Context context) {
        PackageManager pm = context.getPackageManager();
        for (String id : IDS) {
            if (id.equals("classic")) continue;
            if (pm.getComponentEnabledSetting(component(context, id)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                return id;
            }
        }
        return "classic";
    }

    private static ComponentName component(Context context, String id) {
        return new ComponentName(context.getPackageName(), ALIAS_PREFIX + Character.toUpperCase(id.charAt(0)) + id.substring(1));
    }

    private static boolean isKnown(String id) {
        if (id == null) return false;
        for (String known : IDS) {
            if (known.equals(id)) return true;
        }
        return false;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
