import type { Viewer } from "cesium";


export class CameraSyncController {
  private removeCallbacks: Array<() => void> = [];

  connect(viewers: Viewer[]) {
    this.destroy();

    if (viewers.length < 2) {
      return;
    }

    let syncing = false;

    viewers.forEach((sourceViewer, sourceIndex) => {
      const sourceCamera = sourceViewer.camera;
      const sourceChangedEvent = sourceCamera.changed;

      const callback = () => {
        if (syncing || sourceViewer.isDestroyed()) {
          return;
        }

        syncing = true;

        const destination = sourceCamera.positionWC.clone();
        const direction = sourceCamera.directionWC.clone();
        const up = sourceCamera.upWC.clone();

        viewers.forEach((targetViewer, targetIndex) => {
          if (sourceIndex === targetIndex || targetViewer.isDestroyed()) {
            return;
          }

          targetViewer.camera.setView({
            destination,
            orientation: {
              direction,
              up,
            },
          });
        });

        syncing = false;
      };

      sourceChangedEvent.addEventListener(callback);
      this.removeCallbacks.push(() => {
        sourceChangedEvent.removeEventListener(callback);
      });
    });
  }

  destroy() {
    this.removeCallbacks.forEach((removeCallback) => removeCallback());
    this.removeCallbacks = [];
  }
}
