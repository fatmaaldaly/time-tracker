import { Eye, EyeOff } from "lucide-react-native";
import { useState, type ComponentProps } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type FieldProps = ComponentProps<typeof Input> & {
  label: string;
  error?: string | undefined;
  /** Adds a show/hide button for passwords. */
  secret?: boolean;
};

/** A labelled input with its validation message underneath. */
export function FormField({ label, error, secret = false, className, ...props }: FieldProps) {
  const [hidden, setHidden] = useState(true);
  return (
    <View className="gap-2">
      <Label nativeID={`${label}-label`}>{label}</Label>
      <View className="justify-center">
        <Input
          aria-labelledby={`${label}-label`}
          aria-invalid={error !== undefined}
          secureTextEntry={secret && hidden}
          className={cn(error !== undefined && "border-destructive", secret && "pr-12", className)}
          {...props}
        />
        {secret ? (
          <Pressable
            onPress={() => setHidden((value) => !value)}
            className="absolute right-1 h-10 w-10 items-center justify-center rounded-md"
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
            hitSlop={4}
          >
            <Icon as={hidden ? Eye : EyeOff} size={20} className="text-muted-foreground" />
          </Pressable>
        ) : null}
      </View>
      {error !== undefined ? <Text className="text-sm text-destructive">{error}</Text> : null}
    </View>
  );
}
