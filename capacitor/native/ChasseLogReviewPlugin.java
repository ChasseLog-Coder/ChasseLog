package __PKG__;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

// Demande de note Google Play : fenêtre officielle de Google (API In-App Review). Google décide seul de l'afficher ou non (quota).
@CapacitorPlugin(name = "ChasseLogReview")
public class ChasseLogReviewPlugin extends Plugin {
    @PluginMethod
    public void ask(PluginCall call) {
        if (getActivity() == null) { call.resolve(); return; }
        ReviewManager m = ReviewManagerFactory.create(getContext());
        m.requestReviewFlow().addOnCompleteListener(t -> {
            if (!t.isSuccessful() || getActivity() == null) { call.resolve(); return; }
            m.launchReviewFlow(getActivity(), t.getResult()).addOnCompleteListener(x -> call.resolve());
        });
    }
}
