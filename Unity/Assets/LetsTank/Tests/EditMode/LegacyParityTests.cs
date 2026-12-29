using System;
using System.IO;
using System.Runtime.CompilerServices;
using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    // Regenerate via tools/regression/export-v022.mjs using only the frozen JS.
    // The fixture is test data and is excluded from game builds.
    public sealed class LegacyParityTests
    {
#pragma warning disable 0649 // Deserialized data fields.
        [Serializable] sealed class Map
        {
            public int[] hp;
            public float[] x,z;
        }
        [Serializable] sealed class Weapon
        {
            public string name;
            public int capacity;
            public float reload;
        }
        [Serializable] sealed class Channel
        {
            public string name;
            public float x,z,radius,listen,travel;
        }
        [Serializable] sealed class Shot
        {
            public string weapon;
            public int index,ticks,hp;
            public float x,y,z,direction;
            public int[] parts;
        }
        [Serializable] sealed class Baseline
        {
            public string version;
            public Map africa,range;
            public Weapon[] guns;
            public Channel[] radio;
            public Shot[] shots;
        }
#pragma warning restore 0649
        static Baseline Read([CallerFilePath] string source="")
        {
#if UNITY_EDITOR
            string directory=Path.Combine(Application.dataPath,"LetsTank","Tests","EditMode");
#else
            string directory=Path.GetDirectoryName(source);
#endif
            var text=File.ReadAllText(Path.Combine(directory,"Fixtures","v022.json"));
            var expected=JsonUtility.FromJson<Baseline>(text);
            Assert.AreEqual("0.22.0",expected.version);
            return expected;
        }

        [Test]
        public void MapDurabilityAndInitialActorPositionsMatchTheReference()
        {
            var expected=Read();
            CheckMap(Sim.Create(1).field,expected.africa);
            CheckMap(Sim.Create(3).field,expected.range);
        }
        static void CheckMap(FieldState f,Map map)
        {
            CollectionAssert.AreEqual(map.hp,f.hp);
            Assert.AreEqual(map.x.Length,f.units.Length);
            for(int j=0;j<f.units.Length;j++)
            {
                Assert.AreEqual(map.x[j],f.units[j].position.x,.0001f);
                Assert.AreEqual(map.z[j],f.units[j].position.z,.0001f);
            }
        }

        [Test]
        public void ReplayInfantryCrateAndArmorImpactsAtSixtyHertz()
        {
            var shots=Read().shots;
            Assert.IsNotEmpty(shots);
            foreach(var shot in shots)
            {
                var w=Sim.Create(1);
                w.field.units[0].yaw=180;
                Battlefield.Shoot(w,0,shot.weapon,new Vector3(shot.x,shot.y,shot.z),
                    Vector3.forward*shot.direction);
                int ticks=0;
                while (w.field.rounds.Count>0 && ticks<120)
                {
                    w.time+=1f/60;
                    Battlefield.Tick(w,1f/60);
                    ticks++;
                }
                string probe=shot.weapon+" at "+shot.index+" ("+shot.x+", "+shot.y+", "+shot.z+")";
                Assert.AreEqual(shot.ticks,ticks,probe);
                Assert.AreEqual(shot.hp,w.field.hp[shot.index],probe);
                if(shot.parts.Length>0)
                    CollectionAssert.AreEqual(shot.parts,w.field.units[0].parts,probe);
            }
        }

        [Test]
        public void LastRoundTriggersTheReferenceReloadForEveryWeapon()
        {
            var guns=Read().guns;
            Assert.AreEqual(guns.Length,Sim.Guns.Length);
            for(int i=0;i<guns.Length;i++)
            {
                var w=Sim.Create(3);
                w.field.live=false;
                var p=w.players[0];
                if (i>0) Sim.Step(w,new[]{new InputFrame{slot=i+1}},1f/60);
                Assert.AreEqual(guns[i].name,p.holding);
                Assert.AreEqual(guns[i].capacity,p.ammo[i]);
                p.ammo[i]=1;
                Sim.Step(w,new[]{new InputFrame{click=true}},1f/60);
                Assert.AreEqual(0,p.ammo[i]);
                Assert.AreEqual(guns[i].reload,p.reload,.0001f);
                for(int j=0;j<Mathf.RoundToInt(guns[i].reload*60);j++) Sim.Step(w,null,1f/60);
                Assert.AreEqual(guns[i].capacity,p.ammo[i]);
            }
        }

        [Test]
        public void EachChannelRevealsOnlyItsSectorAndPredictsTheOriginalTravelTime()
        {
            var channels=Read().radio;
            Assert.AreEqual(channels.Length,Sim.Stations.Length);
            for(int i=0;i<channels.Length;i++)
            {
                var w=Sim.Create(0);
                w.players[0].position=new Vector3(0,0,-.37f);
                w.tank.channel=i;
                Sim.Step(w,new[]{new InputFrame{click=true,target="radio"}},1f/60);
                var u=channels[i];
                Assert.AreEqual(u.name,Sim.CallSigns[i]);
                Assert.AreEqual(u.x,Sim.Stations[i].x);
                Assert.AreEqual(u.z,Sim.Stations[i].z);
                Assert.AreEqual(u.radius,Sim.Radius[i]);
                Assert.AreEqual(u.listen,w.tank.listen,.0001f);
                for(int j=0;j<Mathf.RoundToInt(u.listen*60);j++) Sim.Step(w,null,1f/60);
                Assert.AreEqual(1<<i,w.tank.known);
                Sim.Step(w,new[]{new InputFrame{click=true}},1f/60);
                Assert.AreEqual(i,w.tank.support);
                Assert.AreEqual(u.travel,w.tank.eta,.0001f);
            }
        }
    }
}
