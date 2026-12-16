/**
 * How much slower a detector gets when its input is four times as long.
 *
 * A time budget ("under 4,000 ms") measures the machine as much as the code:
 * CI's coverage run is about 25 times slower than a laptop and varies from
 * run to run, so a budget either fails on a slow runner or is too loose to
 * catch anything. The ratio between two sizes does not depend on the
 * machine. Linear code is about 4 times slower on 4 times the input;
 * quadratic code is about 16 times slower.
 *
 * `run` is called once to warm up (compiling the word lists), then once with
 * `n` repetitions and once with `4 * n`.
 */
export function slowdownAt4x(run: (repeat: number) => void, n: number): number {
  run(Math.max(1, Math.floor(n / 10)))
  const time = (repeat: number): number => {
    const t = performance.now()
    run(repeat)
    return performance.now() - t
  }
  const small = time(n)
  const large = time(4 * n)
  return large / Math.max(small, 1)
}

/**
 * The most a 4 times longer input may slow a detector down. Twice the linear
 * 4, so a noisy runner does not fail it, and half the quadratic 16.
 */
export const LINEAR_AT_4X = 8
