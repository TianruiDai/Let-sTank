using System.Collections;
using System.Reflection;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace LetsTank.Tests
{
    public sealed class BootTests
    {
        [UnityTest]
        public IEnumerator NativeSceneEntersHangar()
        {
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            yield return null;
            Assert.IsTrue(GameObject.Find("Rainbird").GetComponent<TankGame>().isActiveAndEnabled);
            Assert.IsNotNull(Camera.main);
            Assert.IsNotNull(GameObject.Find("Turret"));
            Assert.IsNotNull(GameObject.Find("Field"));
            LogAssert.NoUnexpectedReceived();
        }

        [UnityTest]
        public IEnumerator HangarStreetOpensCrewChoiceBeforeSoloDriverAndRangeRemainsOnFoot()
        {
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            var game=GameObject.Find("Rainbird").GetComponent<TankGame>();
            Assert.IsNotNull(Resources.Load<Texture2D>("BellfoundryMenu"));
            Assert.IsNotNull(Resources.Load<Texture2D>("HangarMarks"));
            const BindingFlags flags=BindingFlags.Instance|BindingFlags.NonPublic;
            var world=typeof(TankGame).GetProperty("world",flags);
            var home=typeof(TankGame).GetMethod("ReturnHome",flags);
            typeof(TankGame).GetMethod("PlayStreet",flags).Invoke(game,null);
            yield return null;
            Assert.AreEqual("Net",typeof(TankGame).GetField("panel",flags).GetValue(game).ToString());
            Assert.AreEqual(BellfoundryLocks.FrontId,typeof(TankGame).GetField("customMap",flags).GetValue(game));
            typeof(TankGame).GetMethod("PlayStreetSolo",flags).Invoke(game,null);
            yield return null;
            var street=(WorldState)world.GetValue(game);
            Assert.AreEqual(MapLibrary.CustomMode,street.mode);
            Assert.AreEqual(BellfoundryLocks.FrontId,street.mapId);
            Assert.IsTrue(BellfoundryDirector.IsActive);
            Assert.AreEqual(1,street.players[0].seat);
            Assert.IsFalse(street.players[0].outside);
            home.Invoke(game,new object[]{""});
            yield return null;
            typeof(TankGame).GetMethod("PlayTraining",flags).Invoke(game,null);
            yield return null;
            var range=(WorldState)world.GetValue(game);
            Assert.AreEqual(3,range.mode);
            Assert.IsTrue(range.players[0].outside);
            Assert.IsFalse(BellfoundryDirector.IsActive);
            home.Invoke(game,new object[]{""});
            yield return null;
            LogAssert.NoUnexpectedReceived();
        }

        [UnityTest]
        public IEnumerator RangeShowsPhysicalReloadAndOverShoulderAimWithoutChangingTheShotOrigin()
        {
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            var game=GameObject.Find("Rainbird").GetComponent<TankGame>();
            const BindingFlags flags=BindingFlags.Instance|BindingFlags.NonPublic;
            var third=typeof(TankGame).GetField("third",flags);
            third.SetValue(game,false);
            typeof(TankGame).GetMethod("PlayTraining",flags).Invoke(game,null);
            var w=(WorldState)typeof(TankGame).GetProperty("world",flags).GetValue(game);
            var p=w.players[0];
            w.field.live=false;
            var draw=typeof(TankGame).GetMethod("LateUpdate",flags);
            void Frame() => draw.Invoke(game,null);
            void Step(InputFrame input)
            {
                Sim.Step(w,new[] {input},1f/60);
                Frame();
            }
            Frame();
            var eye=Camera.main.transform;
            var hands=eye.Find("Viewmodel");
            if (!Resources.Load<GameObject>("Overrides/guns") && !Resources.Load<GameObject>("Overrides/Items/pistol"))
            {
                var mag=Art.Find(hands,"M1911_magazine");
                var slide=Art.Find(hands,"M1911_slide");
                Assert.IsNotNull(mag);
                Assert.IsNotNull(slide);
                Vector3 inserted=mag.localPosition, closed=slide.localPosition;
                var check=typeof(TankGame).GetMethod("InspectWeapon",flags);
                var inspect=typeof(TankGame).GetMethod("InspectPhase",flags);
                foreach (var cancel in new[] { new InputFrame {click=true}, new InputFrame {aim=true},
                         new InputFrame {reload=true}, new InputFrame {slot=2} })
                {
                    check.Invoke(game,new object[] { default(InputFrame),true });
                    w.time+=.65f;
                    Frame();
                    Assert.Greater((float)inspect.Invoke(game,null),0);
                    check.Invoke(game,new object[] {cancel,false});
                    Assert.AreEqual(0f,(float)inspect.Invoke(game,null));
                    Assert.AreEqual(Sim.Capacity[0],p.ammo[0]);
                    Assert.AreEqual(0,p.shotCount);
                }
                Step(new InputFrame {click=true});
                Step(default);
                Assert.Less(slide.localPosition.z,closed.z-.02f);
                Step(new InputFrame {reload=true});
                for (int i=0;i<35;i++) Sim.Step(w,null,1f/60);
                Frame();
                Assert.Less(mag.localPosition.y,inserted.y-.1f);
                Step(new InputFrame {slot=2});
                Assert.AreEqual(inserted,mag.localPosition);
                Assert.AreEqual(closed,slide.localPosition);
                Assert.AreEqual(0f,p.reload);
                Assert.AreEqual(Sim.Capacity[0]-1,p.ammo[0]);
                var bolt=Art.Find(hands,"Thompson_bolt");
                if (bolt && !Resources.Load<GameObject>("Overrides/Items/"+Sim.Guns[1]))
                {
                    for (int i=0;i<22;i++) Step(new InputFrame {aim=true});
                    var smg=Art.Find(hands,"Thompson");
                    Vector3 sight=eye.InverseTransformPoint(smg.TransformPoint(Vector3.up*.077f));
                    Assert.Less(Mathf.Abs(sight.x)+Mathf.Abs(sight.y),.002f);
                    float z=bolt.localPosition.z;
                    Step(new InputFrame {aim=true, fire=true, click=true});
                    Step(new InputFrame {aim=true});
                    Assert.Less(bolt.localPosition.z,z-.035f);
                }
            }
            third.SetValue(game,true);
            var before=Sim.Eye(w,0);
            Step(new InputFrame {aim=true});
            Assert.IsTrue(p.aiming);
            Assert.IsFalse(hands.gameObject.activeSelf);
            Assert.AreEqual(before,Sim.Eye(w,0));
            Assert.Greater(Vector3.Distance(eye.position,before),.3f);
            if (Resources.Load<GameObject>("Stock/fieldCrew") && !Resources.Load<GameObject>("Overrides/crew"))
            {
                var patrol=Art.Find(game.transform,"Patrol");
                Assert.IsNotNull(patrol);
                Assert.IsTrue(patrol.gameObject.activeInHierarchy);
                var boot=Art.Find(patrol,"Boot");
                Vector3 planted=boot.position;
                for (int i=0;i<16;i++) Step(new InputFrame {x=1,aim=true});
                Assert.Greater(Vector3.Distance(planted,boot.position),.05f);
                Assert.IsEmpty(patrol.GetComponentsInChildren<Collider>());
            }
            third.SetValue(game,false);
            typeof(TankGame).GetMethod("ReturnHome",flags).Invoke(game,new object[]{""});
        }

        [UnityTest]
        public IEnumerator LaunchMapPreferenceEntersCustomMap()
        {
            PlayerPrefs.SetString("lt.launchMap","trial-yard");
            PlayerPrefs.Save();
            yield return SceneManager.LoadSceneAsync("Hangar",LoadSceneMode.Single);
            yield return null;
            yield return null;
            var game=GameObject.Find("Rainbird").GetComponent<TankGame>();
            Assert.IsTrue(game.isActiveAndEnabled);
            Assert.AreEqual("",PlayerPrefs.GetString("lt.launchMap",""));
            var world=typeof(TankGame).GetProperty("world",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(game) as WorldState;
            Assert.IsNotNull(world);
            Assert.AreEqual(MapLibrary.CustomMode,world.mode);
            Assert.AreEqual("trial-yard",world.mapId);
            Assert.AreEqual(0,world.players[0].seat);
            Assert.IsNotNull(GameObject.Find("Field"));
            LogAssert.NoUnexpectedReceived();
        }
    }
}
