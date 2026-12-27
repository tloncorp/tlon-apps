#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(ShipProfiles, NSObject)

RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(getProfileId)
RCT_EXTERN_METHOD(retryUnlock)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(getSnapshot)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(getSession)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(setSession:(NSString *)session)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(refreshCookie:(NSString *)ship url:(NSString *)url cookie:(NSString *)cookie)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(cookieForURL:(NSString *)url)
RCT_EXTERN_METHOD(select:(NSString *)target adding:(NSString * _Nullable)adding remove:(BOOL)remove dark:(BOOL)dark
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(reloadAfterSelection)
RCT_EXTERN_METHOD(finishSwitch)
RCT_EXTERN_METHOD(notePushRegistration)
RCT_EXTERN_METHOD(checkActivity:(NSString *)notifiedPath allowedPath:(NSString *)allowedPath
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)

+ (BOOL)requiresMainQueueSetup { return NO; }

@end
