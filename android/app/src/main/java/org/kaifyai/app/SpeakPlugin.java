package org.kaifyai.app;

import android.media.AudioAttributes;
import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/**
 * Speaks the counts and corrections of the live form check with the phone's
 * own voice. The WebView has no speech on Android. Used by lib/native/speak.ts.
 */
@CapacitorPlugin(name = "Speak")
public class SpeakPlugin extends Plugin {
    private static final int MAX_LENGTH = 300;
    private TextToSpeech speech;
    private boolean isReady = false;

    @PluginMethod
    public void prepare(PluginCall call) {
        String lang = call.getString("lang", "en");
        getBridge().executeOnMainThread(() -> {
            if (speech != null && isReady) {
                answer(call, lang);
                return;
            }
            shutDown();
            speech = new TextToSpeech(getContext(), status -> getBridge().executeOnMainThread(() -> {
                isReady = speech != null && status == TextToSpeech.SUCCESS;
                answer(call, lang);
            }));
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        boolean isUrgent = Boolean.TRUE.equals(call.getBoolean("urgent", false));
        getBridge().executeOnMainThread(() -> {
            if (isReady && !text.isEmpty() && (isUrgent || !speech.isSpeaking())) {
                String line = text.substring(0, Math.min(MAX_LENGTH, text.length()));
                speech.speak(line, TextToSpeech.QUEUE_FLUSH, null, "kaify-form-check");
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (isReady) speech.stop();
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        shutDown();
        super.handleOnDestroy();
    }

    private void answer(PluginCall call, String lang) {
        boolean hasVoice = isReady && speech.setLanguage(Locale.forLanguageTag(lang)) >= TextToSpeech.LANG_AVAILABLE;
        if (hasVoice) {
            speech.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            );
        }
        JSObject result = new JSObject();
        result.put("value", hasVoice);
        call.resolve(result);
    }

    private void shutDown() {
        if (speech != null) speech.shutdown();
        speech = null;
        isReady = false;
    }
}
