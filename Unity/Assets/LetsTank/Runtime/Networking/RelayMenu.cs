using System;
using System.Threading;
using Unity.Services.Relay;
using UnityEngine;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        bool internet;
        string relayCode="";
        CancellationTokenSource relayRequest;
        double requestStart;

        void CancelRelay()
        {
            var request=relayRequest;
            relayRequest=null;
            if (request!=null) { request.Cancel(); request.Dispose(); }
        }

        async void BeginRelay(bool host,string profile=null)
        {
            if (session.IsNetworked || relayRequest!=null) return;
            if (!UnityRelay.Linked) { ReturnHome("本版本未绑定 Unity Cloud 项目，请使用局域网。"); return; }
            relayCode=relayCode.Trim().ToUpperInvariant();
            if (!host && !UnityRelay.ValidCode(relayCode))
            { message="请输入 6–12 位公网房间码"; return; }
            internet=true;
            message="";
            Switch(Panel.Connecting);
            requestStart=Time.realtimeSinceStartupAsDouble;
            relayRequest=new CancellationTokenSource();
            var token=relayRequest.Token;
            try
            {
                var transport=await UnityRelay.Open(host,relayCode,profile,token);
                if (token.IsCancellationRequested) { transport.Dispose(); return; }
                CrewSession next;
                string map=PlayableMap;
                try { next=host ? (map!="" ? CrewSession.Host(map,transport) : CrewSession.Host(chosen,transport)) : CrewSession.Join(transport); }
                catch { transport.Dispose(); throw; }
                var previous=session;
                session=next;
                previous?.Dispose();
            }
            catch (Exception ex)
            {
                if (!token.IsCancellationRequested)
                {
                    // No raw service messages, allocation IDs or authentication data in the UI.
                    string hint="公网连接失败 · 请检查网络和 Unity 服务配置";
                    if (ex is RelayServiceException error)
                    {
                        if (error.Reason==RelayExceptionReason.JoinCodeNotFound ||
                            error.Reason==RelayExceptionReason.AllocationNotFound)
                            hint="房间码无效或已失效 · 请向房主确认";
                        else hint="公网连接失败 · Relay "+(int)error.Reason+" · 请检查项目权限或房间人数";
                    }
                    ReturnHome(hint);
                }
            }
            finally
            {
                if (!token.IsCancellationRequested) CancelRelay();
            }
        }
    }
}
