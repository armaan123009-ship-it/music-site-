package com.music.site;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.BridgeActivity;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private ListenableFuture<MediaController> controllerFuture;
    private MediaController mediaController;
    private WebView attachedWebView;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            attachedWebView = this.bridge.getWebView();
            WebSettings settings = attachedWebView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

            attachedWebView.addJavascriptInterface(new PlaybackBridge(), "AndroidPlaybackBridge");
        }

        initMediaController();
    }

    private void initMediaController() {
        SessionToken sessionToken = new SessionToken(
            this,
            new ComponentName(this, MediaPlaybackService.class)
        );
        controllerFuture = new MediaController.Builder(this, sessionToken).buildAsync();
        controllerFuture.addListener(() -> {
            try {
                mediaController = controllerFuture.get();
                mediaController.addListener(new Player.Listener() {
                    @Override
                    public void onIsPlayingChanged(boolean isPlaying) {
                        dispatchNativeState();
                    }

                    @Override
                    public void onMediaItemTransition(MediaItem mediaItem, int reason) {
                        dispatchNativeState();
                    }

                    @Override
                    public void onPlaybackStateChanged(int playbackState) {
                        dispatchNativeState();
                    }

                    @Override
                    public void onPlayerError(@NonNull PlaybackException error) {
                        dispatchNativeError(error.getMessage());
                    }
                });
                dispatchNativeState();
            } catch (Exception e) {
                e.printStackTrace();
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void dispatchNativeState() {
        if (attachedWebView == null || mediaController == null) return;
        final String json = buildPlaybackStateJson();
        runOnUiThread(() -> {
            if (attachedWebView != null) {
                attachedWebView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('android-playback-state',{detail:" + json + "}));",
                    null
                );
            }
        });
    }

    private void dispatchNativeError(String msg) {
        if (attachedWebView == null) return;
        String safe = JSONObject.quote(msg != null ? msg : "Native playback error");
        runOnUiThread(() -> {
            if (attachedWebView != null) {
                attachedWebView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('android-playback-error',{detail:{message:" + safe + "}}));",
                    null
                );
            }
        });
    }

    private String buildPlaybackStateJson() {
        try {
            JSONObject obj = new JSONObject();
            if (mediaController != null) {
                MediaItem cur = mediaController.getCurrentMediaItem();
                obj.put("isPlaying", mediaController.isPlaying());
                obj.put("playWhenReady", mediaController.getPlayWhenReady());
                obj.put("playbackState", mediaController.getPlaybackState());
                obj.put("currentMediaId", cur != null ? cur.mediaId : "");
                obj.put("currentIndex", mediaController.getCurrentMediaItemIndex());
                obj.put("positionMs", Math.max(0, mediaController.getCurrentPosition()));
                long dur = mediaController.getDuration();
                obj.put("durationMs", dur > 0 ? dur : 0);
            } else {
                obj.put("isPlaying", false);
                obj.put("currentMediaId", "");
                obj.put("currentIndex", -1);
                obj.put("positionMs", 0);
                obj.put("durationMs", 0);
            }
            return obj.toString();
        } catch (Exception e) {
            return "{\"isPlaying\":false,\"currentMediaId\":\"\",\"currentIndex\":-1,\"positionMs\":0,\"durationMs\":0}";
        }
    }

    private final class PlaybackBridge {
        @JavascriptInterface
        public boolean isNativePlaybackAvailable() {
            return true;
        }

        @JavascriptInterface
        public void playQueue(String queueJson, int startIndex, long startPositionMs) {
            runOnUiThread(() -> {
                if (mediaController == null) {
                    initMediaController();
                    return;
                }
                try {
                    JSONArray arr = new JSONArray(queueJson);
                    List<MediaItem> items = new ArrayList<>();
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject t = arr.getJSONObject(i);
                        String id = t.optString("id", "");
                        String audioUrl = t.optString("audioUrl", "");
                        if (id.isEmpty() || audioUrl.isEmpty()) continue;

                        MediaMetadata.Builder meta = new MediaMetadata.Builder()
                            .setTitle(t.optString("title", "Unknown Track"))
                            .setArtist(t.optString("artistName", "Unknown Artist"))
                            .setAlbumTitle(t.optString("albumTitle", "MusicSite"));

                        String artwork = t.optString("coverImage", "");
                        if (artwork.startsWith("http://") || artwork.startsWith("https://")) {
                            meta.setArtworkUri(Uri.parse(artwork));
                        }

                        items.add(
                            new MediaItem.Builder()
                                .setMediaId(id)
                                .setUri(audioUrl)
                                .setMediaMetadata(meta.build())
                                .build()
                        );
                    }
                    if (items.isEmpty()) return;
                    int safeIndex = Math.max(0, Math.min(startIndex, items.size() - 1));
                    mediaController.setMediaItems(items, safeIndex, Math.max(0, startPositionMs));
                    mediaController.prepare();
                    mediaController.play();
                    dispatchNativeState();
                } catch (Exception e) {
                    dispatchNativeError(e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void play() {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    mediaController.play();
                }
            });
        }

        @JavascriptInterface
        public void pause() {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    mediaController.pause();
                }
            });
        }

        @JavascriptInterface
        public void seekTo(long positionMs) {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    mediaController.seekTo(Math.max(0, positionMs));
                }
            });
        }

        @JavascriptInterface
        public void next() {
            runOnUiThread(() -> {
                if (mediaController != null && mediaController.hasNextMediaItem()) {
                    mediaController.seekToNextMediaItem();
                }
            });
        }

        @JavascriptInterface
        public void prev() {
            runOnUiThread(() -> {
                if (mediaController != null && mediaController.hasPreviousMediaItem()) {
                    mediaController.seekToPreviousMediaItem();
                }
            });
        }

        @JavascriptInterface
        public void setRepeatMode(int mode) {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    int m = mode == 1 ? Player.REPEAT_MODE_ONE : (mode == 2 ? Player.REPEAT_MODE_ALL : Player.REPEAT_MODE_OFF);
                    mediaController.setRepeatMode(m);
                }
            });
        }

        @JavascriptInterface
        public void setShuffleEnabled(boolean enabled) {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    mediaController.setShuffleModeEnabled(enabled);
                }
            });
        }

        @JavascriptInterface
        public void setVolume(float volume) {
            runOnUiThread(() -> {
                if (mediaController != null) {
                    mediaController.setVolume(Math.max(0f, Math.min(1f, volume)));
                }
            });
        }

        @JavascriptInterface
        public String getPlaybackStateJson() {
            return buildPlaybackStateJson();
        }

        // Legacy compatibility shims
        @JavascriptInterface
        public void startForegroundService(String title, String artist) {
            play();
        }

        @JavascriptInterface
        public void stopForegroundService() {
            pause();
        }
    }

    @Override
    public void onDestroy() {
        if (controllerFuture != null) {
            MediaController.releaseFuture(controllerFuture);
            controllerFuture = null;
        }
        mediaController = null;
        attachedWebView = null;
        super.onDestroy();
    }
}
