using NUnit.Framework;
using UnityEngine;

namespace LetsTank.Tests
{
    public sealed class FieldRulesTests
    {
        static void Advance(WorldState w,int ticks)
        {
            for (int n=0;n<ticks;++n)
            {
                w.time+=1f/60;
                Battlefield.Tick(w,1f/60);
            }
        }

        [Test]
        public void PracticeLanesTrackHitsAndReplaceFallenTargets()
        {
            var w=Sim.Create(3);
            Assert.AreEqual(30,w.field.hp.Length);
            Battlefield.Shoot(w,0,"rifle",new Vector3(0,1.4f,0),Vector3.forward);
            Assert.AreEqual(0,w.field.hp[0]);
            Assert.AreEqual(1,w.field.kills);
            Assert.AreEqual(1,w.field.shots);
            Assert.AreEqual(1,w.field.hits);
            Advance(w,171);
            Assert.AreEqual(100,w.field.hp[0]);
            Assert.AreEqual(1,w.field.kills);
        }

        [Test]
        public void OnlyTheShooterGetsConfirmationAndOnlyForDamage()
        {
            var w=Sim.Create(3);
            Sim.Join(w,1);
            var shot=new Vector3(0,1.4f,0);
            Battlefield.Shoot(w,1,"pistol",shot,Vector3.forward);
            Assert.AreEqual(0f,w.players[0].hitUntil);
            Assert.Greater(w.players[1].hitUntil,w.time);
            Assert.IsFalse(w.players[1].lethalHit);
            Battlefield.Shoot(w,1,"pistol",shot,Vector3.forward);
            Assert.IsTrue(w.players[1].lethalHit);
            Advance(w,16);
            Assert.Less(w.players[1].hitUntil,w.time);
            var armor=Sim.Create(1);
            Battlefield.Shoot(armor,0,"pistol",new Vector3(0,1.1f,4),Vector3.forward);
            Assert.AreEqual(0f,armor.players[0].hitUntil);
        }

        [Test]
        public void NeighboringDrumsChainAndDamageAnExposedCrewman()
        {
            var w=Sim.Create(1);
            var p=w.players[0];
            p.outside=true;
            p.position=new Vector3(-4.42f,0,11.6f);
            Battlefield.Shoot(w,0,"pistol2",new Vector3(-5.18f,.6f,9),Vector3.forward);
            Assert.AreEqual(0,w.field.hp[13]);
            Assert.AreEqual(0,w.field.hp[14]);
            Assert.Less(p.hp,100);
        }

        [Test]
        public void AnArmorPiercingRoundHasTravelTimeAndDamagesASubsystem()
        {
            var w=Sim.Create(1);
            Assert.AreEqual(129,w.field.hp.Length);
            Battlefield.Shoot(w,0,"AP",new Vector3(0,1.1f,4),Vector3.forward);
            Assert.AreEqual(160,w.field.hp[0]);
            Advance(w,30);
            Assert.Less(w.field.hp[0],160);
            Assert.Contains(0,w.field.units[0].parts);
            Assert.AreEqual(0,w.field.rounds.Count);
        }

        [Test]
        public void TheBreachChangesCollisionAndSurvivesSerialization()
        {
            var w=Sim.Create(1);
            var wall=new Vector3(4,0,16);
            Assert.IsTrue(Battlefield.Blocked(w,wall,.23f));
            Battlefield.Shoot(w,0,"AP",new Vector3(4,1.2f,13),Vector3.forward);
            Advance(w,12);
            Assert.IsFalse(Battlefield.Blocked(w,wall,.23f));
            var copy=JsonUtility.FromJson<WorldState>(JsonUtility.ToJson(w));
            Assert.IsFalse(Battlefield.Blocked(copy,wall,.23f));
            Assert.IsTrue(Battlefield.Blocked(copy,wall+Vector3.right*1.33f,.23f));
            Battlefield.Init(w);
            Assert.IsTrue(Battlefield.Blocked(w,wall,.23f));
        }

        [Test]
        public void CeasefireFreezesPatrolsAndRemovesIncomingRounds()
        {
            var w=Sim.Create(2);
            var plane=w.field.units[2];
            var initial=plane.position;
            Advance(w,60);
            Assert.Greater((plane.position-initial).sqrMagnitude,1);
            var frozen=plane.position;
            w.field.live=false;
            w.field.rounds.Add(new FieldRound{from=0,type="shell",position=Vector3.up*5});
            Advance(w,60);
            Assert.AreEqual(frozen,plane.position);
            Assert.AreEqual(0,w.field.rounds.Count);
        }
    }
}
