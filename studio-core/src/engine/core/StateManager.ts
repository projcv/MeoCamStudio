import type { ActionType, MoodType } from '../../tokens/tokens';
import type { ExpressionId } from '../../tokens/face';
import type { InteractionStep, InteractionVerb } from '../../schemas/v2';
import type {
  CrowdDirective,
  LightingDirective,
  ScriptSceneObject,
  WeatherDirective,
} from '../../schemas/index';
import type { CharacterPosture } from '../actions/types';

export type ObjectRuntimeState =
  | 'idle'
  | 'moving'
  | 'held'
  | 'used'
  | 'pushed'
  | 'pulled'
  | 'thrown'
  | 'ridden'
  | 'open'
  | 'closed';

export interface CharacterRuntimeState {
  characterId: string;
  posture: CharacterPosture;
  holdingPropId: string | null;
  mountedObjectId: string | null;
  lastAction: ActionType;
  mood: MoodType;
  expression?: ExpressionId;
  activeLocation?: string;
}

export interface SceneObjectRuntimeState {
  objectId: string;
  state: ObjectRuntimeState;
  ownerId: string | null;
  x?: number;
  z?: number;
}

export interface StateValidationIssue {
  code:
    | 'INVALID_ANIMATION_TRANSITION'
    | 'INVALID_OBJECT_STATE'
    | 'INVALID_CHARACTER_STATE'
    | 'MISSING_REQUIRED_ATTACHMENT';
  severity: 'error' | 'warning' | 'info';
  message: string;
}

const VALID_POSTURE_TRANSITIONS: Record<CharacterPosture, readonly CharacterPosture[]> = {
  standing: ['standing', 'sitting', 'lying', 'kneeling', 'crouching', 'moving', 'riding', 'interacting'],
  moving: ['standing', 'moving', 'sitting', 'kneeling', 'crouching', 'riding', 'interacting'],
  sitting: ['sitting', 'standing', 'interacting', 'lying', 'moving'],
  kneeling: ['kneeling', 'standing', 'crouching', 'lying', 'interacting'],
  crouching: ['crouching', 'standing', 'kneeling', 'lying', 'moving', 'interacting'],
  lying: ['lying', 'kneeling', 'sitting', 'standing', 'interacting'],
  riding: ['riding', 'standing', 'interacting'],
  interacting: ['standing', 'sitting', 'lying', 'kneeling', 'crouching', 'moving', 'riding', 'interacting'],
};

/**
 * Stateful deterministic manager tracking characters, props, 3D objects, weather, lighting,
 * and crowd state across sequential script lines / shots with automatic scene-change resets.
 */
export class EngineStateManager {
  private activeSceneId: string = 'old_study';
  private readonly characters = new Map<string, CharacterRuntimeState>();
  private readonly objects = new Map<string, SceneObjectRuntimeState>();
  private weather: WeatherDirective = {
    type: 'clear',
    intensity: 0,
    wind: 0,
    wind_dir_deg: 25,
    duration_sec: 2.0,
  };
  private lighting: LightingDirective = {
    preset: 'daylight',
    intensity: 1,
    enabled: true,
    duration_sec: 1.5,
  };
  private crowd: CrowdDirective | null = null;

  public resetForScene(sceneId: string): void {
    this.activeSceneId = sceneId;
    this.characters.clear();
    this.objects.clear();
    this.weather = { type: 'clear', intensity: 0, wind: 0, wind_dir_deg: 25, duration_sec: 2.0 };
    this.lighting = { preset: 'daylight', intensity: 1, enabled: true, duration_sec: 1.5 };
    this.crowd = null;
  }

  public getSceneId(): string {
    return this.activeSceneId;
  }

  public getWeather(): WeatherDirective {
    return { ...this.weather };
  }

  public setWeather(next: WeatherDirective): void {
    this.weather = { ...next };
  }

  public getLighting(): LightingDirective {
    return { ...this.lighting };
  }

  public setLighting(next: LightingDirective): void {
    this.lighting = { ...next };
  }

  public getCrowd(): CrowdDirective | null {
    return this.crowd ? { ...this.crowd } : null;
  }

  public setCrowd(next: CrowdDirective | null): void {
    this.crowd = next ? { ...next } : null;
  }

  public ensureCharacter(characterId: string): CharacterRuntimeState {
    let state = this.characters.get(characterId);
    if (!state) {
      state = {
        characterId,
        posture: 'standing',
        holdingPropId: null,
        mountedObjectId: null,
        lastAction: 'idle',
        mood: 'neutral',
      };
      this.characters.set(characterId, state);
    }
    return state;
  }

  public getCharacterState(characterId: string): CharacterRuntimeState | undefined {
    const s = this.characters.get(characterId);
    return s ? { ...s } : undefined;
  }

  public getObjectState(objectId: string): SceneObjectRuntimeState | undefined {
    const o = this.objects.get(objectId);
    return o ? { ...o } : undefined;
  }

  public registerSceneObject(dir: ScriptSceneObject): StateValidationIssue[] {
    const issues: StateValidationIssue[] = [];
    const existing = this.objects.get(dir.asset_id);
    const prevState = existing?.state ?? 'idle';

    let nextState: ObjectRuntimeState = prevState;
    if (dir.to_x !== undefined || dir.to_z !== undefined || dir.anim === 'walk' || dir.anim === 'run') {
      nextState = 'moving';
    } else if (dir.interact === 'ride_on' || dir.interact === 'drive') {
      nextState = 'ridden';
    } else if (dir.interact === 'hold_in_hand') {
      nextState = 'held';
    } else if (dir.interact === 'walk_and_interact' || dir.interact === 'pet' || dir.interact === 'feed' || dir.interact === 'sit_on') {
      nextState = 'used';
    } else {
      nextState = 'idle';
    }

    this.objects.set(dir.asset_id, {
      objectId: dir.asset_id,
      state: nextState,
      ownerId: dir.actor ?? existing?.ownerId ?? null,
      x: dir.to_x ?? dir.x ?? existing?.x,
      z: dir.to_z ?? dir.z ?? existing?.z,
    });

    if (dir.actor) {
      const char = this.ensureCharacter(dir.actor);
      if (dir.interact === 'ride_on' || dir.interact === 'drive') {
        char.posture = 'riding';
        char.mountedObjectId = dir.asset_id;
      } else if (dir.interact === 'sit_on') {
        char.posture = 'sitting';
      } else if (dir.interact === 'hold_in_hand') {
        char.holdingPropId = dir.asset_id;
      }
    }

    return issues;
  }

  /**
   * Validates & applies a character action + optional interaction verb chain.
   * Returns any non-fatal warnings / logical state violations so the parser/linter can report them cleanly.
   */
  public applyCharacterLine(params: {
    characterId: string;
    action: ActionType;
    mood: MoodType;
    expression?: ExpressionId;
    propId?: string;
    actSteps?: readonly InteractionStep[];
  }): StateValidationIssue[] {
    const issues: StateValidationIssue[] = [];
    const char = this.ensureCharacter(params.characterId);
    char.mood = params.mood;
    if (params.expression) {
      char.expression = params.expression;
    }

    if (params.propId && params.propId !== 'none') {
      char.holdingPropId = params.propId;
      this.objects.set(params.propId, {
        objectId: params.propId,
        state: 'held',
        ownerId: params.characterId,
      });
    }

    // Check posture transition from action
    const targetPosture = this.actionToPosture(params.action);
    if (char.posture === 'lying' && (params.action === 'run' || params.action === 'jump')) {
      issues.push({
        code: 'INVALID_ANIMATION_TRANSITION',
        severity: 'warning',
        message: `Nhân vật "${params.characterId}" đang nằm (lying) không nên chuyển thẳng sang "${params.action}" mà chưa đứng dậy (stand_up).`,
      });
    } else if (char.posture === 'riding' && (params.action === 'lie_down' || params.action === 'crawl' || params.action === 'kneel')) {
      issues.push({
        code: 'INVALID_CHARACTER_STATE',
        severity: 'warning',
        message: `Nhân vật "${params.characterId}" đang cưỡi/lái "${char.mountedObjectId ?? 'phương tiện'}", cần xuống (dismount) trước khi "${params.action}".`,
      });
    } else if (!VALID_POSTURE_TRANSITIONS[char.posture].includes(targetPosture)) {
      issues.push({
        code: 'INVALID_ANIMATION_TRANSITION',
        severity: 'warning',
        message: `Chuyển trạng thái tư thế "${char.posture}" -> "${targetPosture}" chưa mượt; nên chèn bước trung gian.`,
      });
    }

    char.posture = targetPosture;
    char.lastAction = params.action;

    // Apply each interaction verb step sequentially
    if (params.actSteps && params.actSteps.length > 0) {
      for (const step of params.actSteps) {
        this.applyVerbStep(char, step, issues);
      }
    }

    return issues;
  }

  private actionToPosture(action: ActionType): CharacterPosture {
    switch (action) {
      case 'sit':
        return 'sitting';
      case 'lie_down':
      case 'crawl':
        return 'lying';
      case 'kneel':
        return 'kneeling';
      case 'crouch':
        return 'crouching';
      case 'walk':
      case 'run':
      case 'walk_back':
      case 'push_cart':
      case 'carry':
      case 'dance':
        return 'moving';
      case 'eat':
      case 'hold':
      case 'hug':
      case 'push':
      case 'pull':
      case 'throw':
      case 'catch':
      case 'sweep':
      case 'dig':
      case 'cut':
      case 'write':
      case 'photograph':
      case 'play':
        return 'interacting';
      default:
        return 'standing';
    }
  }

  private applyVerbStep(
    char: CharacterRuntimeState,
    step: InteractionStep,
    issues: StateValidationIssue[]
  ): void {
    const verb: InteractionVerb = step.verb;
    const arg0 = step.args[0] ?? '';

    switch (verb) {
      case 'sit': {
        if (char.posture === 'riding') {
          issues.push({
            code: 'INVALID_CHARACTER_STATE',
            severity: 'warning',
            message: `Nhân vật "${char.characterId}" đang cưỡi "${char.mountedObjectId ?? ''}" — nên gọi dismount() trước khi sit().`,
          });
        }
        char.posture = 'sitting';
        break;
      }
      case 'stand_up':
      case 'stand': {
        char.posture = 'standing';
        break;
      }
      case 'kneel': {
        char.posture = 'kneeling';
        break;
      }
      case 'crouch': {
        char.posture = 'crouching';
        break;
      }
      case 'lie_down': {
        if (char.posture === 'riding') {
          issues.push({
            code: 'INVALID_CHARACTER_STATE',
            severity: 'warning',
            message: `Không thể lie_down() khi đang cưỡi "${char.mountedObjectId ?? ''}" — cần dismount() trước.`,
          });
        }
        char.posture = 'lying';
        break;
      }
      case 'walk_to':
      case 'run_to': {
        if (char.posture === 'lying') {
          issues.push({
            code: 'INVALID_ANIMATION_TRANSITION',
            severity: 'warning',
            message: `Nhân vật "${char.characterId}" đang nằm — nên gọi stand_up() trước khi ${verb}().`,
          });
        }
        char.posture = 'moving';
        char.activeLocation = arg0 || char.activeLocation;
        break;
      }
      case 'pick_up':
      case 'hold':
      case 'carry': {
        const propId = arg0 || char.holdingPropId;
        if (!propId) {
          issues.push({
            code: 'MISSING_REQUIRED_ATTACHMENT',
            severity: 'warning',
            message: `Lệnh ${verb}() nên chỉ rõ tên đạo cụ (ví dụ: ${verb}(tea_cup)).`,
          });
        } else {
          const obj = this.objects.get(propId);
          if (obj && obj.state === 'held' && obj.ownerId && obj.ownerId !== char.characterId) {
            issues.push({
              code: 'INVALID_OBJECT_STATE',
              severity: 'warning',
              message: `Đạo cụ "${propId}" đang được "${obj.ownerId}" cầm — nên dùng hand_over(${propId}) trước khi "${char.characterId}" lấy.`,
            });
          }
          char.holdingPropId = propId;
          this.objects.set(propId, { objectId: propId, state: 'held', ownerId: char.characterId });
        }
        break;
      }
      case 'put_down': {
        const propId = arg0 || char.holdingPropId;
        if (arg0 && char.holdingPropId && char.holdingPropId !== arg0) {
          issues.push({
            code: 'INVALID_OBJECT_STATE',
            severity: 'info',
            message: `Nhân vật "${char.characterId}" đang cầm "${char.holdingPropId}" nhưng gọi put_down(${arg0}).`,
          });
        }
        if (propId) {
          this.objects.set(propId, { objectId: propId, state: 'idle', ownerId: null });
        }
        char.holdingPropId = null;
        break;
      }
      case 'hand_over': {
        const propId = arg0 || char.holdingPropId;
        if (propId) {
          this.objects.set(propId, { objectId: propId, state: 'held', ownerId: step.args[1] ?? null });
        }
        char.holdingPropId = null;
        break;
      }
      case 'receive':
      case 'catch': {
        const propId = arg0 || 'letter';
        char.holdingPropId = propId;
        this.objects.set(propId, { objectId: propId, state: 'held', ownerId: char.characterId });
        break;
      }
      case 'throw': {
        const propId = arg0 || char.holdingPropId;
        if (!propId) {
          issues.push({
            code: 'MISSING_REQUIRED_ATTACHMENT',
            severity: 'warning',
            message: `Lệnh throw() của "${char.characterId}" không có đạo cụ đang cầm hoặc tham số vật thể.`,
          });
        } else {
          this.objects.set(propId, { objectId: propId, state: 'thrown', ownerId: null });
        }
        char.holdingPropId = null;
        break;
      }
      case 'ride_on':
      case 'drive': {
        const vehicleId = arg0 || 'vehicle';
        const existingObj = this.objects.get(vehicleId);
        if (existingObj && existingObj.state === 'ridden' && existingObj.ownerId && existingObj.ownerId !== char.characterId) {
          issues.push({
            code: 'INVALID_OBJECT_STATE',
            severity: 'warning',
            message: `Phương tiện/vật cưỡi "${vehicleId}" đang có "${existingObj.ownerId}" điều khiển.`,
          });
        }
        char.posture = 'riding';
        char.mountedObjectId = vehicleId;
        this.objects.set(vehicleId, { objectId: vehicleId, state: 'ridden', ownerId: char.characterId });
        break;
      }
      case 'dismount': {
        if (char.posture !== 'riding' && !char.mountedObjectId) {
          issues.push({
            code: 'INVALID_CHARACTER_STATE',
            severity: 'info',
            message: `Nhân vật "${char.characterId}" gọi dismount() nhưng hiện không ở trạng thái đang cưỡi/lái.`,
          });
        }
        if (char.mountedObjectId) {
          this.objects.set(char.mountedObjectId, {
            objectId: char.mountedObjectId,
            state: 'idle',
            ownerId: null,
          });
        }
        char.mountedObjectId = null;
        char.posture = 'standing';
        break;
      }
      case 'push': {
        if (arg0) {
          this.objects.set(arg0, { objectId: arg0, state: 'pushed', ownerId: char.characterId });
        }
        char.posture = 'interacting';
        break;
      }
      case 'pull': {
        if (arg0) {
          this.objects.set(arg0, { objectId: arg0, state: 'pulled', ownerId: char.characterId });
        }
        char.posture = 'interacting';
        break;
      }
      case 'open_door': {
        this.objects.set(arg0 || 'door', { objectId: arg0 || 'door', state: 'open', ownerId: char.characterId });
        break;
      }
      case 'pet':
      case 'feed':
      case 'eat':
      case 'drink':
      case 'read':
      case 'write':
      case 'sweep':
      case 'dig':
      case 'cut':
      case 'photograph':
      case 'play': {
        if (arg0) {
          this.objects.set(arg0, { objectId: arg0, state: 'used', ownerId: char.characterId });
        }
        break;
      }
      default:
        break;
    }
  }
}
