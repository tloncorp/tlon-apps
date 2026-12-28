import * as db from '@tloncorp/shared/db';
import { Icon } from '@tloncorp/ui';
import { XStack } from 'tamagui';

const deliveryLabels: Record<db.PostDeliveryStatus, string> = {
  enqueued: 'Message queued',
  pending: 'Sending message',
  sent: 'Message sent',
  failed: 'Message failed to send',
  needs_verification: 'Checking message delivery',
};

export const ChatMessageDeliveryStatus = XStack.styleable<{
  status: db.PostDeliveryStatus;
}>(({ status, ...props }, ref) => {
  return (
    <XStack
      accessible
      role="status"
      aria-live="polite"
      aria-label={deliveryLabels[status]}
      alignItems="center"
      justifyContent="center"
      width={24}
      height={24}
      ref={ref}
      backgroundColor={'$transparentBackground'}
      borderRadius={'$xs'}
      testID="ChatMessageDeliveryStatus"
      {...props}
    >
      {status === 'sent' ? (
        <>
          <Icon type="ChevronRight" customSize={[16, 16]} />
          <Icon type="ChevronRight" customSize={[16, 16]} marginLeft={-10} />
        </>
      ) : (
        <Icon
          type={
            status === 'pending'
              ? 'ChevronRight'
              : status === 'failed'
                ? 'Bang'
                : 'Clock'
          }
          color={status === 'failed' ? '$negativeActionText' : '$primaryText'}
          customSize={[16, 16]}
        />
      )}
    </XStack>
  );
});
