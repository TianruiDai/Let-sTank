namespace LetsTank
{
    // Local button policy. The simulation and remote peers still receive only
    // level-triggered InputFrame.run and InputFrame.crouch values.
    public sealed class MovementButtons
    {
        public bool ToggleRun { get; private set; }
        public bool ToggleCrouch { get; private set; }
        public bool Run { get; private set; }
        public bool Crouch { get; private set; }
        bool outside;

        public void Configure(bool toggleRun,bool toggleCrouch)
        {
            ToggleRun=toggleRun;
            ToggleCrouch=toggleCrouch;
            Clear();
        }

        public void Clear() { Run=Crouch=false; }

        public void Sample(bool canMove,bool isOutside,bool runHeld,bool crouchHeld,
                           bool runPressed,bool crouchPressed)
        {
            if (!canMove || isOutside!=outside) Clear();
            outside=isOutside;
            if (!canMove) return;

            // Only a fresh press can latch an action. Coming back to the game
            // with a modifier still held cannot accidentally switch it on.
            if (crouchPressed)
            {
                Run=false;
                if (ToggleCrouch) Crouch=!Crouch;
            }
            else if (runPressed && (ToggleCrouch || !crouchHeld))
            {
                Crouch=false;
                if (ToggleRun) Run=!Run;
            }
            if (!ToggleCrouch) Crouch=crouchHeld;
            if (!ToggleRun) Run=runHeld;
            if (Crouch) Run=false;
        }
    }
}
