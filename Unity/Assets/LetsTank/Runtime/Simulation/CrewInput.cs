namespace LetsTank
{
    // Owns the one-tick envelope around InputFrame: held continuous controls carry over,
    // edge-triggered controls survive until consumed, and both sides of the wire agree
    // without duplicating the field list in every caller.
    internal static class CrewInput
    {
        public static void Merge(ref InputFrame held, InputFrame sample)
        {
            sample.dx += held.dx; sample.dy += held.dy;
            sample.jump |= held.jump; sample.reload |= held.reload; sample.melee |= held.melee;
            sample.heal |= held.heal; sample.leave |= held.leave; sample.use |= held.use;
            if (held.click && !sample.click) { sample.click = true; sample.target = held.target; }
            if (sample.slot == 0) sample.slot = held.slot;
            if (sample.channel == 0) sample.channel = held.channel;
            if (sample.emote == 0) sample.emote = held.emote;
            held = sample;
        }

        public static void Consume(ref InputFrame f)
        {
            f.dx = f.dy = 0; f.jump = f.reload = f.melee = f.click = f.heal = f.use = f.leave = false;
            f.slot = f.channel = f.emote = 0;
        }
    }
}
