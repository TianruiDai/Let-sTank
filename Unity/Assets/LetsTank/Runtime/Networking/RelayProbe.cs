#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
using System;
using System.Collections;
using System.IO;
using UnityEngine;

namespace LetsTank
{
    public sealed partial class TankGame
    {
        // Explicit Windows probe only. Exercise the production menu, UTP, command
        // window, fixed-step simulation and replica. No loopback fallback.
        IEnumerator Start()
        {
            var args=Environment.GetCommandLineArgs();
            bool hosting=Array.IndexOf(args,"-ltRelayProbeHost")>=0;
            if (!hosting && Array.IndexOf(args,"-ltRelayProbeGuest")<0) yield break;
            probing=true;
            Application.targetFrameRate=60;
            if (!UnityRelay.Linked) { ProbeFailure("CLOUD_NOT_LINKED"); yield break; }
            if (!hosting)
            {
                relayCode=Environment.GetEnvironmentVariable("LT_PROBE_JOIN") ?? "";
                if (!UnityRelay.ValidCode(relayCode)) { ProbeFailure("INVALID_CODE"); yield break; }
            }
            chosen=0;
            BeginRelay(hosting,hosting?"lt_probe_host":"lt_probe_guest");
            double deadline=Time.realtimeSinceStartupAsDouble+180;
            int phase=0;
            while (Time.realtimeSinceStartupAsDouble<deadline)
            {
                yield return null;
                if (panel==Panel.Connecting) continue;
                if (!Playing || !session.IsNetworked || !session.IsRelay || session.IsHost!=hosting ||
                    !session.Ready || world.mode!=0)
                { ProbeFailure("CONNECTION"); yield break; }
                if (hosting)
                {
                    if (phase==0)
                    {
                        // The harness points -logFile at its unique temporary folder.
                        // Hand the invitation to it once, outside logs and artifacts.
                        var folder=Path.GetDirectoryName(Application.consoleLogPath);
                        string handoff=Path.Combine(folder,"invite.tmp");
                        using (var writer=new StreamWriter(File.Open(handoff,FileMode.CreateNew,FileAccess.Write)))
                            writer.Write(session.Code);
                        File.Move(handoff,Path.Combine(folder,"invite.txt"));
                        phase=1;
                    }
                    var guest=world.players[1];
                    if (!guest.active) continue;
                    if (phase==1 && NearAngle(guest.yaw,17)) phase=2;
                    if (phase!=2 || !NearAngle(guest.yaw,26)) continue;
                    // Keep sending authoritative snapshots until the guest sees 26.
                    yield return new WaitForSecondsRealtime(2);
                }
                else
                {
                    if (local!=1 || !Me.active) { ProbeFailure("ROSTER"); yield break; }
                    if (phase==0) { session.Submit(new InputFrame{dx=17},Time.realtimeSinceStartupAsDouble); phase=1; }
                    else if (phase==1 && NearAngle(Me.yaw,17)) { session.Submit(new InputFrame{dx=9},Time.realtimeSinceStartupAsDouble); phase=2; }
                    if (phase!=2 || !NearAngle(Me.yaw,26)) continue;
                }
                Debug.Log("LT_RELAY_PASSED "+(hosting?"Host":"Guest")+" "+Application.version);
                Application.Quit(0);
                yield break;
            }
            ProbeFailure("TIMEOUT");
        }

        static bool NearAngle(float yaw,int target) => Mathf.Abs(Mathf.DeltaAngle(yaw,target))<.01f;
        static void ProbeFailure(string reason)
        {
            Debug.LogError("LT_RELAY_FAILED "+reason);
            Application.Quit(41);
        }
    }
}
#endif
