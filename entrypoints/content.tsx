import ReactDOM from 'react-dom/client';
import { TimerOverlay } from '@/components/TimerOverlay';
import { send } from '@/lib/messages';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const { tabId } = await send({ type: 'whoami' });
    if (tabId === undefined) return;

    const ui = await createShadowRootUi(ctx, {
      name: 'study-tracker-timer',
      position: 'inline',
      anchor: 'body',
      onMount(container) {
        const root = ReactDOM.createRoot(container);
        root.render(<TimerOverlay tabId={tabId} />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });
    ui.mount();
  },
});
