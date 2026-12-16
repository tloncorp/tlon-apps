import { client } from '@tloncorp/api/client/urbit';
import { createWriteConfirmationEval } from '@tloncorp/api/dev/writeConfirmationEval';
import { Alert, AppState, Platform, Share } from 'react-native';

let running = false;

export function startWriteConfirmationEval(transport: 'sse' | 'websocket') {
  if (running) {
    Alert.alert('Write eval already running');
    return;
  }
  Alert.alert(
    `Run ${transport} write eval?`,
    'Use a disposable ship with the transport-benchmark Messages channel. Sends 20 real posts over about 40 seconds, then allows 30 seconds for recovery. Background the app or toggle connectivity during the run. Returning to the foreground may extend its duration.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Run',
        onPress: () => {
          void run(transport);
        },
      },
    ]
  );
}

async function run(transport: 'sse' | 'websocket') {
  running = true;
  let session:
    | Awaited<ReturnType<typeof createWriteConfirmationEval>>
    | undefined;
  let stateListener: ReturnType<typeof AppState.addEventListener> | undefined;
  try {
    session = await createWriteConfirmationEval(
      // oxlint-disable-next-line tlon/no-raw-desk-request -- Read the session transport for a dev-only isolated eval, never mutate the app client.
      client,
      transport,
      // oxlint-disable-next-line tlon/no-raw-desk-request -- Read-only identity for the dedicated eval channel.
      `chat/${client.nodeId}/transport-benchmark`
    );
    session.mark('device', {
      platform: Platform.OS,
      version: Platform.Version,
      state: AppState.currentState,
    });
    stateListener = AppState.addEventListener('change', (state) =>
      session?.mark('app-state', state)
    );
    console.log('WRITE_CONFIRMATION_EVAL_READY', transport);
    const pokes: Promise<unknown>[] = [];
    for (let i = 0; i < 20; i++) {
      pokes.push(session.send());
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    await Promise.all(pokes);
    await new Promise((resolve) => setTimeout(resolve, 30000));
    await session.reconcile();
    const result = session.snapshot();
    console.log('WRITE_CONFIRMATION_EVAL_RESULT', JSON.stringify(result));
    await Share.share({
      message: JSON.stringify(result, null, 2),
      title: 'Write confirmation eval',
    });
  } catch (error) {
    console.error('WRITE_CONFIRMATION_EVAL_FAILED', error, session?.snapshot());
    Alert.alert('Write eval failed', String(error));
  } finally {
    stateListener?.remove();
    try {
      await session?.close();
    } catch (error) {
      console.error('WRITE_CONFIRMATION_EVAL_CLEANUP_FAILED', error);
    } finally {
      running = false;
    }
  }
}
