using NUnit.Framework;

namespace LetsTank.Tests
{
    public sealed class MovementButtonsTests
    {
        MovementButtons buttons;
        bool lastShift, lastCtrl;

        [SetUp]
        public void Reset() { buttons=new MovementButtons(); lastShift=lastCtrl=false; }

        void Tick(bool shift=false,bool ctrl=false,bool canMove=true,bool outside=true)
        {
            buttons.Sample(canMove,outside,shift,ctrl,shift&&!lastShift,ctrl&&!lastCtrl);
            lastShift=shift; lastCtrl=ctrl;
        }

        [TestCase(false,false)]
        [TestCase(false,true)]
        [TestCase(true,false)]
        [TestCase(true,true)]
        public void RunAndCrouchModesAreIndependent(bool runToggle,bool crouchToggle)
        {
            buttons.Configure(runToggle,crouchToggle);
            Tick();
            for(int i=0;i<20;i++) { Tick(shift:true); Assert.IsTrue(buttons.Run); }
            Tick(); Assert.AreEqual(runToggle,buttons.Run);
            Tick(shift:true); Tick(); Assert.IsFalse(buttons.Run);
            for(int i=0;i<20;i++) { Tick(ctrl:true); Assert.IsTrue(buttons.Crouch); }
            Tick(); Assert.AreEqual(crouchToggle,buttons.Crouch);
            Tick(ctrl:true); Tick(); Assert.IsFalse(buttons.Crouch);
        }

        [Test]
        public void LastNewActionCancelsAnOppositeLatch()
        {
            buttons.Configure(true,true);
            Tick(shift:true); Tick(); Tick(ctrl:true); Tick();
            Assert.IsFalse(buttons.Run);
            Assert.IsTrue(buttons.Crouch);
            Tick(shift:true); Tick();
            Assert.IsTrue(buttons.Run);
            Assert.IsFalse(buttons.Crouch);
        }

        [Test]
        public void HeldCrouchSuppressesSprintAndCannotQueueIt()
        {
            buttons.Configure(true,false);
            Tick(ctrl:true); Tick(shift:true,ctrl:true);
            Assert.IsFalse(buttons.Run);
            Assert.IsTrue(buttons.Crouch);
            Tick();
            Assert.IsFalse(buttons.Run);
            Assert.IsFalse(buttons.Crouch);
        }

        [Test]
        public void ASeatDeathClimbOrChangeOfSpaceResetsToggles()
        {
            buttons.Configure(true,true);
            Tick(shift:true); Tick();
            Tick(canMove:false); Tick();
            Assert.IsFalse(buttons.Run);
            Tick(ctrl:true); Tick();
            Tick(outside:false);
            Assert.IsFalse(buttons.Crouch);
            Tick(ctrl:true,outside:false); Tick(outside:false);
            Assert.IsTrue(buttons.Crouch);
            buttons.Clear();
            Tick(outside:false);
            Assert.IsFalse(buttons.Crouch);
        }

        [Test]
        public void HeldKeyAcrossPauseDoesNotRelatch()
        {
            buttons.Configure(true,true);
            Tick(shift:true);
            buttons.Clear();
            Tick(shift:true);
            Assert.IsFalse(buttons.Run);
            Tick();
            Tick(shift:true);
            Assert.IsTrue(buttons.Run);
        }

        [Test]
        public void DefaultsAndRestoredDefaultsRequireHoldingBothButtons()
        {
            Tick(shift:true); Tick(); Assert.IsFalse(buttons.Run);
            Tick(ctrl:true); Tick(); Assert.IsFalse(buttons.Crouch);
            buttons.Configure(true,true);
            Tick(shift:true); Tick(); Assert.IsTrue(buttons.Run);
            buttons.Configure(false,false); Tick(); Assert.IsFalse(buttons.Run);
            Tick(ctrl:true); Tick(); Assert.IsFalse(buttons.Crouch);
        }
    }
}
