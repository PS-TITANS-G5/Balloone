export type RoundNumber = 1 | 2 | 3;
export type BalloonKind = 'blue' | 'red' | 'enemy';

export const ROUND_DURATION_SECONDS = 15 * 60;

const POINTS: Record<BalloonKind, number> = {
  blue: 1,
  red: 2,
  enemy: 4,
};

export class CompetitionState {
  round: RoundNumber = 1;
  remainingSeconds = ROUND_DURATION_SECONDS;
  running = false;
  counts: Record<BalloonKind, number> = { blue: 0, red: 0, enemy: 0 };
  private history: BalloonKind[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private changed: () => void) {}

  get totalPoints() {
    return (
      this.counts.blue * POINTS.blue +
      this.counts.red * POINTS.red +
      this.counts.enemy * POINTS.enemy
    );
  }

  get canUndo() {
    return this.history.length > 0;
  }

  get formattedTime() {
    const minutes = Math.floor(this.remainingSeconds / 60);
    const seconds = this.remainingSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  get urgency(): 'normal' | 'warning' | 'ended' {
    if (this.remainingSeconds === 0) return 'ended';
    if (this.remainingSeconds <= 120) return 'warning';
    return 'normal';
  }

  setRound(round: RoundNumber) {
    this.round = round;
    this.changed();
  }

  toggleTimer() {
    if (this.running) {
      this.pauseTimer();
      return;
    }
    if (this.remainingSeconds === 0) {
      this.remainingSeconds = ROUND_DURATION_SECONDS;
    }
    this.running = true;
    this.timer = setInterval(() => {
      if (this.remainingSeconds > 0) {
        this.remainingSeconds--;
      }
      if (this.remainingSeconds === 0) {
        this.pauseTimer();
        return;
      }
      this.changed();
    }, 1000);
    this.changed();
  }

  pauseTimer() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.running = false;
    this.changed();
  }

  resetTimer() {
    this.pauseTimer();
    this.remainingSeconds = ROUND_DURATION_SECONDS;
    this.changed();
  }

  addScore(kind: BalloonKind) {
    this.counts[kind]++;
    this.history.push(kind);
    this.changed();
  }

  undoScore() {
    const last = this.history.pop();
    if (!last) return;
    this.counts[last] = Math.max(0, this.counts[last] - 1);
    this.changed();
  }

  resetScore() {
    this.counts = { blue: 0, red: 0, enemy: 0 };
    this.history = [];
    this.changed();
  }
}
